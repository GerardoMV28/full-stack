/// Manages asynchronous task-list state with Riverpod.
library;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../domain/task.dart';

/// Immutable UI state for the task list screen.
class TaskListState {
  /// Creates a task list state snapshot.
  const TaskListState({
    this.loading = false,
    this.tasks = const [],
    this.errorMessage,
  });

  /// Whether tasks are currently being loaded.
  final bool loading;

  /// Loaded tasks owned by the signed-in user.
  final List<Task> tasks;

  /// Safe, user-displayable error message if loading failed.
  final String? errorMessage;

  /// Returns an updated state copy.
  TaskListState copyWith({
    bool? loading,
    List<Task>? tasks,
    String? errorMessage,
    bool clearError = false,
  }) {
    return TaskListState(
      loading: loading ?? this.loading,
      tasks: tasks ?? this.tasks,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Coordinates task loading and mutations outside Flutter widgets.
class TaskController extends Notifier<TaskListState> {
  @override
  TaskListState build() => const TaskListState();

  /// Loads the current user's tasks from the API.
  Future<void> loadTasks() async {
    state = state.copyWith(loading: true, clearError: true);
    try {
      final items = await ref.read(taskRepositoryProvider).list();
      state = TaskListState(loading: false, tasks: items);
    } on ApiException catch (e) {
      state = state.copyWith(loading: false, errorMessage: e.message);
    } catch (_) {
      state = state.copyWith(
        loading: false,
        errorMessage: 'Could not load tasks. Try again.',
      );
    }
  }

  /// Creates a new task and prepends it to the list.
  Future<void> createTask(String title, String? description) async {
    final created = await ref
        .read(taskRepositoryProvider)
        .create(title, description);
    state = state.copyWith(tasks: [created, ...state.tasks], clearError: true);
  }

  /// Updates an existing task's title and description.
  Future<void> updateTask(
    String taskId,
    String title,
    String? description,
  ) async {
    final updated = await ref
        .read(taskRepositoryProvider)
        .update(taskId, title, description);
    state = state.copyWith(
      tasks: [
        for (final t in state.tasks)
          if (t.id == updated.id) updated else t,
      ],
      clearError: true,
    );
  }

  /// Toggles a task's completed flag.
  Future<void> toggleTask(Task task) async {
    final updated = await ref
        .read(taskRepositoryProvider)
        .setCompleted(task, !task.completed);
    state = state.copyWith(
      tasks: [
        for (final t in state.tasks)
          if (t.id == updated.id) updated else t,
      ],
      clearError: true,
    );
  }

  /// Deletes a task by identifier.
  Future<void> deleteTask(Task task) async {
    await ref.read(taskRepositoryProvider).delete(task.id);
    state = state.copyWith(
      tasks: state.tasks.where((t) => t.id != task.id).toList(),
      clearError: true,
    );
  }
}

/// Provides the task list state and actions.
final tasksProvider = NotifierProvider<TaskController, TaskListState>(
  TaskController.new,
);
