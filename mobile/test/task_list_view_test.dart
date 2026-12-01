/// Verifies loading, empty, error, and populated states of TaskListView.
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/tasks/domain/task.dart';
import 'package:mobile/features/tasks/presentation/task_list_view.dart';

void main() {
  testWidgets('renders loading state', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: TaskListView(
            loading: true,
            tasks: const [],
            errorMessage: null,
            onRetry: () {},
            onToggle: (_) {},
            onDelete: (_) {},
          ),
        ),
      ),
    );

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
  });

  testWidgets('renders empty state', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: TaskListView(
            loading: false,
            tasks: const [],
            errorMessage: null,
            onRetry: () {},
            onToggle: (_) {},
            onDelete: (_) {},
          ),
        ),
      ),
    );

    expect(find.text('No tasks yet. Add your first task.'), findsOneWidget);
  });

  testWidgets('renders error state and invokes onRetry once', (tester) async {
    var retried = 0;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: TaskListView(
            loading: false,
            tasks: const [],
            errorMessage: 'Could not connect to the server.',
            onRetry: () => retried++,
            onToggle: (_) {},
            onDelete: (_) {},
          ),
        ),
      ),
    );

    expect(find.text('Could not connect to the server.'), findsOneWidget);
    await tester.tap(find.text('Retry'));
    await tester.pump();
    expect(retried, 1);
  });

  testWidgets('renders populated tasks and fires toggle and delete callbacks', (
    tester,
  ) async {
    Task? toggled;
    Task? deleted;
    const sample = Task(
      id: 'tsk_1',
      title: 'Review API security',
      description: 'Check ownership and validation',
      completed: false,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: TaskListView(
            loading: false,
            tasks: const [sample],
            errorMessage: null,
            onRetry: () {},
            onToggle: (t) => toggled = t,
            onDelete: (t) => deleted = t,
          ),
        ),
      ),
    );

    expect(find.text('Review API security'), findsOneWidget);
    expect(find.text('Check ownership and validation'), findsOneWidget);

    await tester.tap(find.byType(Checkbox));
    expect(toggled?.id, 'tsk_1');

    await tester.tap(find.byTooltip('Delete task'));
    expect(deleted?.id, 'tsk_1');
  });
}
