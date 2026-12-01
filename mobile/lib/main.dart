/// Entry point for the Secure Task Manager Flutter client.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/providers.dart';
import 'features/auth/presentation/login_page.dart';
import 'features/tasks/presentation/task_page.dart';

void main() {
  runApp(const ProviderScope(child: SecureTaskManagerApp()));
}

/// Root widget wiring authentication state to the active screen.
class SecureTaskManagerApp extends ConsumerWidget {
  /// Creates the root application widget.
  const SecureTaskManagerApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isAuthenticated = ref.watch(authStateProvider);

    return MaterialApp(
      title: 'Secure Task Manager',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
        useMaterial3: true,
      ),
      home: isAuthenticated ? const TaskPage() : const LoginPage(),
    );
  }
}
