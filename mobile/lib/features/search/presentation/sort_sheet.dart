import 'package:material_ui/material_ui.dart';

import '../../../shared/widgets/widgets.dart';
import '../../maps/domain/place.dart';
import '../domain/search_models.dart';

Future<SearchSort?> showSortSheet(
  BuildContext context, {
  required SearchSort current,
  required Place place,
}) => showAppBottomSheet<SearchSort>(
  context,
  isScrollControlled: false,
  builder: (ctx) => SafeArea(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: Align(
            alignment: Alignment.centerLeft,
            child: Text(
              'Sort by',
              style: Theme.of(ctx).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
        ),
        RadioGroup<SearchSort>(
          groupValue: current,
          onChanged: (v) => Navigator.of(ctx).pop(v),
          child: Column(
            children: [
              for (final s in SearchSort.values)
                RadioListTile<SearchSort>(
                  value: s,
                  title: Text(s.label),
                  subtitle: s == SearchSort.nearest && place.kind != PlaceKind.city
                      ? const Text('Choose a city first')
                      : null,
                  enabled: s != SearchSort.nearest || place.kind == PlaceKind.city,
                ),
            ],
          ),
        ),
      ],
    ),
  ),
);
