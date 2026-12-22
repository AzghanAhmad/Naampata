import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/category.dart';
import '../domain/filter_visibility.dart';
import '../domain/search_models.dart';

/// Opens the filters; returns the new filters or null when dismissed.
Future<SearchFilters?> showFiltersSheet(
  BuildContext context, {
  required SearchFilters current,
  SearchFacets? facets,
  CategoryTree? categories,
}) => showAppBottomSheet<SearchFilters>(
  context,
  builder: (_) => FractionallySizedBox(
    heightFactor: 0.92,
    child: FiltersSheet(initial: current, facets: facets, categories: categories),
  ),
);

class FiltersSheet extends StatefulWidget {
  const FiltersSheet({super.key, required this.initial, this.facets, this.categories});

  final SearchFilters initial;
  final SearchFacets? facets;
  final CategoryTree? categories;

  @override
  State<FiltersSheet> createState() => _FiltersSheetState();
}

class _FiltersSheetState extends State<FiltersSheet> {
  late SearchFilters _f = widget.initial;

  List<String> _toggle(List<String> list, String v) =>
      list.contains(v) ? list.where((e) => e != v).toList() : [...list, v];

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final facets = widget.facets;
    final cats = widget.categories?.flatten() ?? const [];

    final amenityAll = optionsFromFacet(facets?.amenities ?? const {}, _f.amenities);
    final workAll = optionsFromFacet(facets?.workModes ?? const {}, _f.workModes);
    final sellsAll = optionsFromFacet(facets?.sellsTo ?? const {}, _f.sellsTo);

    return SafeArea(
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 8, 0),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Filters',
                    style: t.titleMedium?.copyWith(fontWeight: FontWeight.w600),
                  ),
                ),
                TextButton(
                  onPressed: () => setState(
                    () => _f = SearchFilters(
                      categoryId: _f.categoryId,
                      categoryName: _f.categoryName,
                    ),
                  ),
                  child: const Text('Clear all'),
                ),
                IconButton(
                  tooltip: 'Close',
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (cats.isNotEmpty) ...[
                  Text('Category', style: t.labelLarge),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String?>(
                    key: const Key('filter-category'),
                    isExpanded: true,
                    initialValue: cats.any((e) => e.$1.id == _f.categoryId) ? _f.categoryId : null,
                    items: [
                      const DropdownMenuItem<String?>(value: null, child: Text('Any category')),
                      for (final (node, depth) in cats)
                        DropdownMenuItem<String?>(
                          value: node.id,
                          child: Text(
                            '${'   ' * depth}${node.name}',
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                    ],
                    onChanged: (v) => setState(() {
                      final node = widget.categories?.byId(v);
                      _f = _f.copyWith(categoryId: v, categoryName: node?.name);
                    }),
                  ),
                  const SizedBox(height: 16),
                ],
                if (openNowVisible(facets, _f.openNow))
                  SwitchListTile(
                    key: const Key('filter-open-now'),
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Open now'),
                    value: _f.openNow,
                    onChanged: (v) => setState(() => _f = _f.copyWith(openNow: v)),
                  ),
                if (openNowVisible(facets, _f.onlineNow))
                  SwitchListTile(
                    key: const Key('filter-online-now'),
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Online now'),
                    value: _f.onlineNow,
                    onChanged: (v) => setState(() => _f = _f.copyWith(onlineNow: v)),
                  ),
                _group(context, 'Price range', [
                  for (final p in priceRangeOptions)
                    _checkbox(
                      'price-$p',
                      priceRangeLabel(p),
                      _f.priceRange.contains(p),
                      disabled: priceRangeDisabled(facets, _f, p),
                      onChanged: () =>
                          setState(() => _f = _f.copyWith(priceRange: _toggle(_f.priceRange, p))),
                    ),
                ]),
                if (experienceVisible(facets, _f.experience, 5) ||
                    experienceVisible(facets, _f.experience, 10))
                  _group(context, 'Experience', [
                    Wrap(
                      spacing: 8,
                      children: [
                        for (final y in const [5, 10])
                          if (experienceVisible(facets, _f.experience, y))
                            ChoiceChip(
                              key: Key('experience-$y'),
                              label: Text('$y+ years'),
                              selected: _f.experience == y,
                              materialTapTargetSize: MaterialTapTargetSize.padded,
                              onSelected: (v) =>
                                  setState(() => _f = _f.copyWith(experience: v ? y : null)),
                            ),
                      ],
                    ),
                  ]),
                _facetGroup(
                  context,
                  'Amenities',
                  'am',
                  amenityAll,
                  facets?.amenities,
                  _f.amenities,
                  (v) => setState(() => _f = _f.copyWith(amenities: _toggle(_f.amenities, v))),
                ),
                _facetGroup(
                  context,
                  'How they work',
                  'work',
                  workAll,
                  facets?.workModes,
                  _f.workModes,
                  (v) => setState(() => _f = _f.copyWith(workModes: _toggle(_f.workModes, v))),
                ),
                _facetGroup(
                  context,
                  'Who they sell to',
                  'sells',
                  sellsAll,
                  facets?.sellsTo,
                  _f.sellsTo,
                  (v) => setState(() => _f = _f.copyWith(sellsTo: _toggle(_f.sellsTo, v))),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: AppButton(label: 'Show results', onPressed: () => Navigator.of(context).pop(_f)),
          ),
        ],
      ),
    );
  }

  Widget _group(BuildContext context, String title, List<Widget> children) => Padding(
    padding: const EdgeInsets.only(top: 8, bottom: 8),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(header: true, child: Text(title, style: Theme.of(context).textTheme.labelLarge)),
        const SizedBox(height: 4),
        ...children,
      ],
    ),
  );

  Widget _checkbox(
    String key,
    String label,
    bool value, {
    required VoidCallback onChanged,
    bool disabled = false,
  }) => CheckboxListTile(
    key: Key(key),
    contentPadding: EdgeInsets.zero,
    controlAffinity: ListTileControlAffinity.leading,
    title: Text(label, style: TextStyle(color: disabled ? AppColors.placeholder : null)),
    value: value,
    onChanged: disabled ? null : (_) => onChanged(),
  );

  /// A facet-driven group: hidden when no value is left to show.
  Widget _facetGroup(
    BuildContext context,
    String title,
    String prefix,
    List<String> all,
    Map<String, int>? facet,
    List<String> selected,
    void Function(String) onToggle,
  ) {
    final visible = visibleOptions(all, facet, selected);
    if (visible.isEmpty) return const SizedBox.shrink();
    return _group(context, title, [
      for (final o in visible)
        _checkbox(
          '$prefix-$o',
          o,
          selected.contains(o),
          disabled: isEmptyValue(facet, selected, o),
          onChanged: () => onToggle(o),
        ),
    ]);
  }
}
