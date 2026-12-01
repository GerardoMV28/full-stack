/// Wires core Riverpod providers for storage, networking, auth, and tasks.
library;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import '../features/auth/data/auth_repository.dart';
import '../features/tasks/data/task_repository.dart';
import 'network/api_client.dart';
import 'storage/token_store.dart';

/// Holds whether the user currently has an active authenticated session.
class AuthStateNotifier extends Notifier<bool> {
  @override
  bool build() => false;

  /// Marks the user as signed in.
  void signIn() => state = true;

  /// Marks the user as signed out.
  void signOut() => state = false;
}

/// Provides platform secure storage for JWT access and refresh tokens.
final tokenStoreProvider = Provider<TokenStore>((ref) {
  return TokenStore(const FlutterSecureStorage());
});

/// Provides the current authentication state.
final authStateProvider = NotifierProvider<AuthStateNotifier, bool>(
  AuthStateNotifier.new,
);

/// Provides the HTTP client configured with automatic single-flight refresh.
final apiClientProvider = Provider<ApiClient>((ref) {
  final httpClient = http.Client();
  ref.onDispose(httpClient.close);

  return ApiClient(
    httpClient,
    ref.read(tokenStoreProvider),
    onSessionExpired: () => ref.read(authStateProvider.notifier).signOut(),
  );
});

/// Provides authentication operations (login, register, logout).
final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(
    ref.read(apiClientProvider),
    ref.read(tokenStoreProvider),
  );
});

/// Provides task CRUD operations backed by the versioned API.
final taskRepositoryProvider = Provider<TaskRepository>((ref) {
  return TaskRepository(ref.read(apiClientProvider));
});
