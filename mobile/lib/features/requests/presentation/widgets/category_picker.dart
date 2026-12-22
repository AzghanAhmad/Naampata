import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../shared/widgets/widgets.dart';
import '../../domain/request_models.dart';
import '../requests_providers.dart';

/// Multi-select categories: each parent is a heading with its sub categories
/// as chips below it. A parent with no children is a chip itself.
class CategoryPicker extends ConsumerWidget {
  const CategoryPicker({
    super.key,
    required this.selected,
    required this.onChanged,
    this.max = RequestValidation.maxCategories,
    this.errorText,
  });

  final List<String> selected;
  final ValueChanged<List<String>> onChanged;
  final int max;
  final String? errorText;

  void _toggle(String id) {
    if (selected.contains(id)) {
      onChanged([...selected]..remove(id));
    } else if (selected.length < max) {
      onChanged([...selected, id]);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    final cats = ref.watch(categoriesProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text.rich(
          TextSpan(
            text: 'Category',
            style: t.labelLarge,
            children: [
              const TextSpan(
                text: ' *',
                style: TextStyle(color: AppColors.brand600),
              ),
              TextSpan(
                text: '  (up to $max, ${selected.length} chosen)',
                style: t.bodySmall?.copyWith(color: AppColors.muted),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        cats.when(
          loading: () => const Skeleton(height: 120),
          error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(categoriesProvider)),
          data: (roots) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final root in roots) ...[
                if (root.children.isNotEmpty) ...[
                  Padding(
                    padding: const EdgeInsets.only(top: 8, bottom: 4),
                    child: Semantics(
                      header: true,
                      child: Text(
                        root.name,
                        style: t.titleSmall?.copyWith(fontWeight: FontWeight.w600),
                      ),
                    ),
                  ),
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    children: [for (final c in root.children) _chip(c)],
                  ),
                ] else
                  Padding(padding: const EdgeInsets.only(top: 8), child: _chip(root)),
              ],
            ],
          ),
        ),
        if (errorText != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(errorText!, style: const TextStyle(color: AppColors.danger, fontSize: 12)),
          ),
      ],
    );
  }

  Widget _chip(CategoryNode c) {
    final on = selected.contains(c.id);
    return FilterChip(
      label: Text(c.name),
      selected: on,
      onSelected: (!on && selected.length >= max) ? null : (_) => _toggle(c.id),
    );
  }
}
