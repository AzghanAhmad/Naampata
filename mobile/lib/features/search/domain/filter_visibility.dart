import 'search_models.dart';

/// Below this many options a zero-result value is hidden; at or above it all
/// stay shown but the empty ones cannot be picked (web S 4.5.8).
const hideZeroResultThreshold = 200;

const priceRangeOptions = <String>['BUDGET', 'MID_RANGE', 'PREMIUM', 'LUXURY'];

/// A value that would give no results. One already picked is never counted
/// as empty, so it can always be removed.
bool isEmptyValue(Map<String, int>? facet, Iterable<String> selected, String value) =>
    facet != null && !selected.contains(value) && (facet[value] ?? 0) == 0;

/// Options to show for one group: `optionCount` is the size of the whole
/// filter (all groups of it). Empty values are hidden when the filter has
/// fewer than [hideZeroResultThreshold] options. Selected ones always stay.
List<String> visibleOptions(
  List<String> options,
  Map<String, int>? facet,
  Iterable<String> selected, {
  int? optionCount,
}) {
  final total = optionCount ?? options.length;
  return options
      .where(
        (o) =>
            selected.contains(o) ||
            total >= hideZeroResultThreshold ||
            !isEmptyValue(facet, selected, o),
      )
      .toList();
}

/// The option universe of a facet group: the values the server reports plus
/// anything already selected (stable order).
List<String> optionsFromFacet(Map<String, int> facet, Iterable<String> selected) {
  final all = {...facet.keys, ...selected}.toList()
    ..sort((a, b) {
      final c = (facet[b] ?? 0).compareTo(facet[a] ?? 0);
      return c != 0 ? c : a.toLowerCase().compareTo(b.toLowerCase());
    });
  return all;
}

/// Price ranges are never hidden; zero ones are only disabled.
bool priceRangeDisabled(SearchFacets? facets, SearchFilters f, String value) =>
    isEmptyValue(facets?.priceRange, f.priceRange, value) && facets != null;

/// "Open now" hides when no result is open and it is not switched on.
bool openNowVisible(SearchFacets? facets, bool active) =>
    facets == null || active || facets.openNow > 0;

/// 5+ / 10+ years: hidden at 0 unless picked.
bool experienceVisible(SearchFacets? facets, int? selected, int years) =>
    facets == null || selected == years || (facets.experience['$years'] ?? 0) > 0;
