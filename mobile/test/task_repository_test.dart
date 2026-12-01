/// Verifies Task JSON serialization, TaskRepository CRUD, and AuthRepository logout.
library;

import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile/core/network/api_client.dart';
import 'package:mobile/features/auth/data/auth_repository.dart';
import 'package:mobile/features/tasks/data/task_repository.dart';
import 'package:mobile/features/tasks/domain/task.dart';

import 'api_client_test.dart';

void main() {
  test('Task.toWriteJson never includes ownerId or id', () {
    const task = Task(
      id: 'tsk_1',
      title: 'Plan release',
      description: 'Run tests',
      completed: false,
    );

    final payload = task.toWriteJson();
    expect(payload.containsKey('ownerId'), false);
    expect(payload.containsKey('id'), false);
    expect(payload['title'], 'Plan release');
    expect(payload['completed'], false);
  });

  test('TaskRepository parses list and create responses', () async {
    final mock = MockClient((request) async {
      if (request.method == 'GET' && request.url.path.endsWith('/tasks')) {
        expect(request.url.queryParameters['page'], '1');
        expect(request.url.queryParameters['limit'], '20');
        return http.Response(
          jsonEncode({
            'items': [
              {
                'id': 'tsk_1',
                'title': 'Existing task',
                'description': null,
                'completed': false,
              },
            ],
          }),
          200,
        );
      }

      if (request.method == 'POST' && request.url.path.endsWith('/tasks')) {
        final sent = jsonDecode(request.body) as Map<String, dynamic>;
        expect(sent.containsKey('ownerId'), false);
        return http.Response(
          jsonEncode({
            'item': {
              'id': 'tsk_2',
              'title': sent['title'],
              'description': sent['description'],
              'completed': false,
            },
          }),
          201,
        );
      }

      return http.Response('{}', 404);
    });

    final client = ApiClient(mock, FakeTokenStore(accessToken: 'acc'));
    final repo = TaskRepository(client);

    final list = await repo.list();
    expect(list.length, 1);
    expect(list.first.title, 'Existing task');

    final created = await repo.create('  New task  ', '  Details  ');
    expect(created.id, 'tsk_2');
    expect(created.title, 'New task');
    expect(created.description, 'Details');
  });

  test('AuthRepository.logout clears local tokens even if server call fails', () async {
    final mock = MockClient((request) async {
      return http.Response('server down', 503);
    });

    final tokens = FakeTokenStore(
      accessToken: 'acc',
      refreshToken: 'ref-token-123456789012345',
    );
    final authRepo = AuthRepository(ApiClient(mock, tokens), tokens);

    await authRepo.logout();
    expect(tokens.cleared, true);
  });
}
