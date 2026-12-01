/// Verifies ApiClient refresh-and-retry, session expiration, and safe errors.
library;

import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile/core/network/api_client.dart';
import 'package:mobile/core/storage/token_store.dart';

class FakeTokenStore implements TokenStore {
  FakeTokenStore({this.accessToken, this.refreshToken});

  String? accessToken;
  String? refreshToken;
  String? savedAccessToken;
  String? savedRefreshToken;
  bool cleared = false;

  @override
  Future<String?> readAccessToken() async => accessToken;

  @override
  Future<String?> readRefreshToken() async => refreshToken;

  @override
  Future<void> saveTokens(String accessToken, String refreshToken) async {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    savedAccessToken = accessToken;
    savedRefreshToken = refreshToken;
  }

  @override
  Future<void> clear() async {
    accessToken = null;
    refreshToken = null;
    cleared = true;
  }
}

void main() {
  test('refreshes once on 401 and retries the original request once', () async {
    var originalCalls = 0;
    var refreshCalls = 0;

    final mock = MockClient((request) async {
      if (request.url.path.endsWith('/auth/refresh')) {
        refreshCalls++;
        return http.Response(
          jsonEncode({
            'accessToken': 'new-access',
            'refreshToken': 'new-refresh',
          }),
          200,
        );
      }

      originalCalls++;
      if (originalCalls == 1) return http.Response('{}', 401);

      expect(request.headers['authorization'], 'Bearer new-access');
      return http.Response(jsonEncode({'items': []}), 200);
    });

    final tokens = FakeTokenStore(
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
    );
    final client = ApiClient(mock, tokens);

    final result = await client.send('GET', 'tasks');

    expect(result['items'], isEmpty);
    expect(refreshCalls, 1);
    expect(originalCalls, 2);
    expect(tokens.savedAccessToken, 'new-access');
    expect(tokens.savedRefreshToken, 'new-refresh');
  });

  test('clears tokens and invokes onSessionExpired when refresh fails', () async {
    var expiredCalled = false;

    final mock = MockClient((request) async {
      return http.Response('{"error":"revoked"}', 401);
    });

    final tokens = FakeTokenStore(
      accessToken: 'old-access',
      refreshToken: 'revoked-refresh',
    );
    final client = ApiClient(
      mock,
      tokens,
      onSessionExpired: () => expiredCalled = true,
    );

    await expectLater(
      client.send('GET', 'tasks'),
      throwsA(
        isA<ApiException>()
            .having((e) => e.statusCode, 'statusCode', 401)
            .having(
              (e) => e.message,
              'message',
              isNot(contains('revoked-refresh')),
            ),
      ),
    );

    expect(tokens.cleared, true);
    expect(expiredCalled, true);
  });

  test(
    'exceptions never expose tokens or raw server bodies on errors or malformed JSON',
    () async {
      final mockError = MockClient((request) async {
        return http.Response('RAW_SQL_INTERNAL_STACK_SECRET_TOKEN', 500);
      });
      final tokens = FakeTokenStore(
        accessToken: 'secret-access-token',
        refreshToken: 'secret-refresh-token',
      );
      final client = ApiClient(mockError, tokens);

      try {
        await client.send('GET', 'tasks');
        fail('Expected ApiException');
      } on ApiException catch (e) {
        expect(e.statusCode, 500);
        expect(e.message, isNot(contains('RAW_SQL')));
        expect(e.message, isNot(contains('secret-access-token')));
      }

      final mockBadJson = MockClient((request) async {
        return http.Response('not-valid-json', 200);
      });
      final clientBadJson = ApiClient(mockBadJson, tokens);

      await expectLater(
        clientBadJson.send('GET', 'tasks'),
        throwsA(
          isA<ApiException>().having(
            (e) => e.message,
            'message',
            'The server returned unexpected data.',
          ),
        ),
      );
    },
  );

  test('maps network/timeout failures to a safe ApiException', () async {
    final mockTimeout = MockClient((request) async {
      throw TimeoutException('request timed out');
    });
    final client = ApiClient(mockTimeout, FakeTokenStore());

    await expectLater(
      client.send('GET', 'tasks'),
      throwsA(
        isA<ApiException>().having(
          (e) => e.message,
          'message',
          contains('Could not connect to the server'),
        ),
      ),
    );
  });
}
