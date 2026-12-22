import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../maps/presentation/place_widgets.dart';
import '../data/search_repository.dart';
import '../domain/search_models.dart';
import '../domain/suggestions.dart';
import 'filters_sheet.dart';
import 'search_providers.dart';
import 'sort_sheet.dart';
import 'widgets/results_list.dart';

/// The Search tab: field with a 300 ms debounce, suggestions, results.
class SearchScreen extends ConsumerStatefulWidget {
  const SearchScreen({
    super.key,
    this.initialQuery,
    this.categoryId,
    this.categoryName,
    this.focus = false,
  });

  final String? initialQuery;
  final String? categoryId;
  final String? categoryName;
  final bool focus;

  @override
  ConsumerState<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends ConsumerState<SearchScreen> {
  static const debounce = Duration(milliseconds: 300);

  final _controller = TextEditingController();
  final _focus = FocusNode();
  Timer? _timer;
  String _debounced = '';
  bool _editing = false;

  @override
  void initState() {
    super.initState();
    _focus.addListener(() {
      if (_focus.hasFocus && !_editing) setState(() => _editing = true);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => _applyParams());
  }

  @override
  void didUpdateWidget(SearchScreen old) {
    super.didUpdateWidget(old);
    if (old.initialQuery != widget.initialQuery ||
        old.categoryId != widget.categoryId ||
        old.focus != widget.focus) {
      _applyParams();
    }
  }

  void _applyParams() {
    if (!mounted) return;
    final hasParams = widget.initialQuery != null || widget.categoryId != null;
    if (hasParams) {
      ref
          .read(searchInputProvider.notifier)
          .start(
            q: widget.initialQuery ?? '',
            categoryId: widget.categoryId,
            categoryName: widget.categoryName,
          );
      _controller.text = widget.initialQuery ?? '';
      _debounced = _controller.text;
      setState(() => _editing = false);
    }
    if (widget.focus) {
      setState(() => _editing = true);
      _focus.requestFocus();
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _onChanged(String v) {
    setState(() => _editing = true);
    _timer?.cancel();
    _timer = Timer(debounce, () {
      if (mounted) setState(() => _debounced = v.trim());
    });
  }

  void _commit(String text, {String? categoryId, String? categoryName}) {
    final q = text.trim();
    _timer?.cancel();
    _controller.text = q;
    _controller.selection = TextSelection.collapsed(offset: q.length);
    _debounced = q;
    final input = ref.read(searchInputProvider.notifier);
    if (categoryId != null) {
      input.start(q: '', categoryId: categoryId, categoryName: categoryName);
      _controller.clear();
      _debounced = '';
    } else {
      input.setQuery(q);
    }
    if (q.isNotEmpty) ref.read(recentSearchesProvider.notifier).add(q);
    _focus.unfocus();
    setState(() => _editing = false);
  }

  void _clear() {
    _timer?.cancel();
    _controller.clear();
    _debounced = '';
    ref.read(searchInputProvider.notifier).setQuery('');
    setState(() => _editing = true);
    _focus.requestFocus();
  }

  @override
  Widget build(BuildContext context) {
    final input = ref.watch(searchInputProvider);
    final query = ref.watch(currentSearchQueryProvider);
    final filters = input.filters;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
              child: Row(
                children: [
                  if (_editing)
                    IconButton(
                      tooltip: 'Back to results',
                      onPressed: () {
                        _focus.unfocus();
                        setState(() => _editing = false);
                      },
                      icon: const Icon(Icons.arrow_back_rounded),
                    ),
                  Expanded(
                    child: TextField(
                      key: const Key('search-field'),
                      controller: _controller,
                      focusNode: _focus,
                      maxLength: 100,
                      buildCounter: (_, {required currentLength, required isFocused, maxLength}) =>
                          null,
                      textInputAction: TextInputAction.search,
                      onChanged: _onChanged,
                      onSubmitted: _commit,
                      decoration: InputDecoration(
                        hintText: 'Search businesses',
                        prefixIcon: const Icon(Icons.search_rounded),
                        suffixIcon: _controller.text.isEmpty
                            ? null
                            : IconButton(
                                tooltip: 'Clear',
                                onPressed: _clear,
                                icon: const Icon(Icons.close_rounded),
                              ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Row(
                children: [
                  const PlaceChip(),
                  const SizedBox(width: 8),
                  ActionChip(
                    avatar: const Icon(Icons.sort_rounded, size: 18),
                    label: Text(input.sort.label),
                    materialTapTargetSize: MaterialTapTargetSize.padded,
                    onPressed: () async {
                      final s = await showSortSheet(
                        context,
                        current: input.sort,
                        place: query.place,
                      );
                      if (s != null) ref.read(searchInputProvider.notifier).setSort(s);
                    },
                  ),
                  const SizedBox(width: 8),
                  ActionChip(
                    avatar: const Icon(Icons.tune_rounded, size: 18),
                    label: Text(
                      filters.activeCount == 0 ? 'Filters' : 'Filters (${filters.activeCount})',
                    ),
                    materialTapTargetSize: MaterialTapTargetSize.padded,
                    onPressed: () => _openFilters(query),
                  ),
                ],
              ),
            ),
            const ViewingBanner(),
            const Divider(height: 1),
            Expanded(
              child: _editing
                  ? _SuggestionsPanel(
                      text: _controller.text,
                      debounced: _debounced,
                      onSearchText: _commit,
                      onCategory: (id, name) => _commit('', categoryId: id, categoryName: name),
                    )
                  : SearchResultsList(query: query, onSearchText: _commit),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openFilters(SearchQuery query) async {
    final facets = ref.read(searchResultsProvider(query)).value?.meta;
    final tree = ref.read(categoriesProvider).value;
    final result = await showFiltersSheet(
      context,
      current: query.filters,
      facets: facets == null ? null : SearchMeta.from(facets).facets,
      categories: tree,
    );
    if (result != null) ref.read(searchInputProvider.notifier).setFilters(result);
  }
}

class _SuggestionsPanel extends ConsumerWidget {
  const _SuggestionsPanel({
    required this.text,
    required this.debounced,
    required this.onSearchText,
    required this.onCategory,
  });

  final String text;
  final String debounced;
  final void Function(String text) onSearchText;
  final void Function(String id, String name) onCategory;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final typed = text.trim();
    if (typed.length < 2) return _emptyBox(context, ref);

    // Server suggestions follow the debounced text; the last row is always
    // there, also while loading or after a failure.
    final async = debounced.length >= 2
        ? ref.watch(suggestionsProvider(debounced))
        : const AsyncData<List<SearchSuggestion>>([]);
    final tree = ref.watch(categoriesProvider).value;
    final rows = buildSuggestionRows(typed, async.value ?? const []);
    String? lastType;
    return ListView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      children: [
        if (async.isLoading) const LinearProgressIndicator(minHeight: 2),
        if (async.hasError)
          Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              "Suggestions aren't available right now. You can still search.",
              style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.muted),
            ),
          ),
        for (final row in rows)
          switch (row) {
            SuggestionItemRow(:final suggestion) => Builder(
              builder: (context) {
                final showTitle = suggestion.type != lastType;
                lastType = suggestion.type;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (showTitle) _title(context, suggestionGroupTitle(suggestion.type)),
                    _item(context, suggestion, tree?.pathOf(suggestion.categoryId)),
                  ],
                );
              },
            ),
            SearchTextRow(:final text) => ListTile(
              key: const Key('search-text-row'),
              minTileHeight: 48,
              leading: const Icon(Icons.search_rounded),
              title: Text('Search “$text”'),
              onTap: () => onSearchText(text),
            ),
          },
      ],
    );
  }

  Widget _item(BuildContext context, SearchSuggestion s, String? path) {
    final icon = switch (s.type) {
      'business' => Icons.storefront_outlined,
      'category' => Icons.category_outlined,
      'product' => Icons.sell_outlined,
      'didYouMean' => Icons.spellcheck_rounded,
      _ => Icons.trending_up_rounded,
    };
    final title = s.type == 'category' ? (path ?? s.text) : s.text;
    return ListTile(
      minTileHeight: 48,
      leading: Icon(icon),
      title: Text(title),
      onTap: () {
        switch (s.type) {
          case 'business' when s.slug != null && s.slug!.isNotEmpty:
            context.push('/business/${s.slug}');
          case 'category' when s.categoryId != null:
            onCategory(s.categoryId!, s.text);
          default:
            onSearchText(s.query ?? s.text);
        }
      },
    );
  }

  Widget _title(BuildContext context, String title) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
    child: Semantics(
      header: true,
      child: Text(
        title,
        style: Theme.of(context).textTheme.labelMedium?.copyWith(color: AppColors.muted),
      ),
    ),
  );

  Widget _emptyBox(BuildContext context, WidgetRef ref) {
    final recent = ref.watch(recentSearchesProvider);
    return ListView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      children: [
        if (recent.isNotEmpty) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 8, 0),
            child: Row(
              children: [
                Expanded(child: _title2(context, 'Recent searches')),
                TextButton(
                  onPressed: () => ref.read(recentSearchesProvider.notifier).clear(),
                  child: const Text('Clear all'),
                ),
              ],
            ),
          ),
          for (final r in recent)
            ListTile(
              minTileHeight: 48,
              leading: const Icon(Icons.history_rounded),
              title: Text(r),
              trailing: IconButton(
                tooltip: 'Remove $r',
                onPressed: () => ref.read(recentSearchesProvider.notifier).remove(r),
                icon: const Icon(Icons.close_rounded, size: 20),
              ),
              onTap: () => onSearchText(r),
            ),
        ],
        _title(context, 'Popular searches'),
        for (final p in popularSearches)
          ListTile(
            minTileHeight: 48,
            leading: const Icon(Icons.trending_up_rounded),
            title: Text(p),
            onTap: () => onSearchText(p),
          ),
      ],
    );
  }

  Widget _title2(BuildContext context, String t) => Semantics(
    header: true,
    child: Text(
      t,
      style: Theme.of(context).textTheme.labelMedium?.copyWith(color: AppColors.muted),
    ),
  );
}
