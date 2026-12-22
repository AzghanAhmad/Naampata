import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../data/location_service.dart';
import '../data/places_repository.dart';
import '../domain/place.dart';
import 'place_provider.dart';

final countriesProvider = FutureProvider<List<Country>>(
  (ref) => ref.watch(placesRepositoryProvider).countries(),
);

final regionsProvider = FutureProvider.family<List<Region>, String>(
  (ref, code) => ref.watch(placesRepositoryProvider).regions(code),
);

/// Opens the place ladder: Worldwide > country > region > city.
Future<void> showPlacePicker(BuildContext context) => showAppBottomSheet<void>(
  context,
  builder: (_) => FractionallySizedBox(heightFactor: 0.9, child: const PlacePickerSheet()),
);

class PlacePickerSheet extends ConsumerStatefulWidget {
  const PlacePickerSheet({super.key});

  @override
  ConsumerState<PlacePickerSheet> createState() => _PlacePickerSheetState();
}

class _PlacePickerSheetState extends ConsumerState<PlacePickerSheet> {
  final _search = TextEditingController();
  Timer? _debounce;
  Country? _country;
  String _q = '';

  // cities for the open country
  final List<City> _cities = [];
  int _page = 0;
  bool _hasMore = false;
  bool _loadingCities = false;
  Object? _citiesError;
  int _token = 0;

  // use my location
  bool _locating = false;
  String? _locationNotice;
  bool _locationSettings = false;

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _pick(Place place) {
    ref.read(placeProvider.notifier).choose(place);
    Navigator.of(context).pop();
  }

  void _openCountry(Country c) {
    setState(() {
      _country = c;
      _q = '';
      _search.clear();
      _locationNotice = null;
    });
    _loadCities(reset: true);
  }

  void _back() {
    setState(() {
      _country = null;
      _q = '';
      _search.clear();
    });
  }

  void _onQuery(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), () {
      if (!mounted) return;
      setState(() => _q = v.trim());
      if (_country != null) _loadCities(reset: true);
    });
  }

  Future<void> _loadCities({bool reset = false}) async {
    final c = _country;
    if (c == null) return;
    if (reset) {
      _token++;
      _cities.clear();
      _page = 0;
      _hasMore = false;
      _citiesError = null;
    } else if (_loadingCities || !_hasMore) {
      return;
    }
    final token = _token;
    setState(() => _loadingCities = true);
    try {
      final res = await ref.read(placesRepositoryProvider).cities(c.code, q: _q, page: _page + 1);
      if (!mounted || token != _token) return;
      setState(() {
        _cities.addAll(res.items.where((e) => e.name.isNotEmpty));
        _page = res.page;
        _hasMore = res.hasMore;
        _loadingCities = false;
      });
    } catch (e) {
      if (!mounted || token != _token) return;
      setState(() {
        _citiesError = e;
        _loadingCities = false;
      });
    }
  }

  Future<void> _useMyLocation() async {
    setState(() {
      _locating = true;
      _locationNotice = null;
      _locationSettings = false;
    });
    final result = await ref.read(locationServiceProvider).currentPoint();
    if (!mounted) return;
    switch (result.outcome) {
      case LocationOutcome.ok:
        try {
          final city = await ref
              .read(placesRepositoryProvider)
              .nearest(result.latitude!, result.longitude!);
          if (!mounted) return;
          if (city == null) {
            setState(() {
              _locating = false;
              _locationNotice = "We don't have a city near you yet. Pick a place from the list.";
            });
            return;
          }
          // The device point is dropped here; only the city is kept.
          final countries = ref.read(countriesProvider).value;
          final name = countries?.where((c) => c.code == city.countryCode).firstOrNull?.name;
          _pick(city.toPlace(countryName: name));
        } catch (e) {
          if (!mounted) return;
          setState(() {
            _locating = false;
            _locationNotice = friendlyError(e);
          });
        }
      case LocationOutcome.denied:
      case LocationOutcome.deniedForever:
        setState(() {
          _locating = false;
          _locationNotice = 'Location is off for NAAMPATA. You can turn it on in your phone settings, or pick a place from the list.';
          _locationSettings = result.outcome == LocationOutcome.deniedForever;
        });
      case LocationOutcome.serviceOff:
        setState(() {
          _locating = false;
          _locationNotice =
              'Location is off on this phone. Turn it on, or pick a place from the list.';
        });
      case LocationOutcome.failed:
        setState(() {
          _locating = false;
          _locationNotice = "We couldn't find your location. Pick a place from the list.";
        });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final country = _country;
    return SafeArea(
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 12, 8, 0),
            child: Row(
              children: [
                if (country != null)
                  IconButton(
                    tooltip: 'Back to countries',
                    onPressed: _back,
                    icon: const Icon(Icons.arrow_back_rounded),
                  )
                else
                  const SizedBox(width: 16),
                Expanded(
                  child: Text(
                    country?.name ?? 'Choose a place',
                    style: t.titleMedium?.copyWith(fontWeight: FontWeight.w600),
                  ),
                ),
                IconButton(
                  tooltip: 'Close',
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
            child: TextField(
              controller: _search,
              onChanged: _onQuery,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: country == null ? 'Find a country' : 'Find a city or region',
                prefixIcon: const Icon(Icons.search_rounded),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: _locating ? null : _useMyLocation,
                icon: _locating
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.my_location_rounded),
                label: const Text('Use my location'),
              ),
            ),
          ),
          if (_locationNotice != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.brand50,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.brand100),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_locationNotice!, style: t.bodyMedium),
                    if (_locationSettings)
                      TextButton(
                        onPressed: () => launchUrl(Uri.parse('app-settings:')),
                        child: const Text('Open settings'),
                      ),
                  ],
                ),
              ),
            ),
          const Divider(height: 1),
          Expanded(child: country == null ? _countryList() : _countryLadder(country)),
        ],
      ),
    );
  }

  Widget _countryList() {
    final countries = ref.watch(countriesProvider);
    final current = ref.watch(placeProvider).home;
    return countries.when(
      loading: () => const SkeletonList(),
      error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(countriesProvider)),
      data: (list) {
        final q = _q.toLowerCase();
        final filtered = q.isEmpty
            ? list
            : list.where((c) => c.name.toLowerCase().contains(q)).toList();
        final showWorldwide = q.isEmpty || 'worldwide'.contains(q);
        return ListView(
          children: [
            if (showWorldwide)
              ListTile(
                minTileHeight: 48,
                leading: const Icon(Icons.public_rounded),
                title: const Text('Worldwide'),
                selected: current.isWorldwide,
                onTap: () => _pick(Place.worldwide),
              ),
            for (final c in filtered)
              ListTile(
                minTileHeight: 48,
                title: Text(c.name),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: () => _openCountry(c),
              ),
            if (filtered.isEmpty && !showWorldwide)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Text('No country matches that. Check the spelling.'),
              ),
          ],
        );
      },
    );
  }

  Widget _countryLadder(Country country) {
    final regions = ref.watch(regionsProvider(country.code));
    final q = _q.toLowerCase();
    final regionRows = (regions.value ?? const <Region>[])
        .where((r) => q.isEmpty || r.name.toLowerCase().contains(q))
        .toList();
    return NotificationListener<ScrollNotification>(
      onNotification: (n) {
        if (n.metrics.pixels >= n.metrics.maxScrollExtent - 200) _loadCities();
        return false;
      },
      child: ListView(
        children: [
          if (q.isEmpty)
            ListTile(
              minTileHeight: 48,
              leading: const Icon(Icons.flag_outlined),
              title: Text('All of ${country.name}'),
              onTap: () => _pick(Place.country(country.code, country.name)),
            ),
          for (final r in regionRows)
            ListTile(
              minTileHeight: 48,
              leading: const Icon(Icons.map_outlined),
              title: Text(r.name),
              subtitle: const Text('Whole region'),
              onTap: () => _pick(
                Place.region(
                  countryCode: country.code,
                  countryName: country.name,
                  regionId: r.id,
                  regionName: r.name,
                ),
              ),
            ),
          if (regions.hasError)
            ListTile(
              title: Text(friendlyError(regions.error)),
              trailing: TextButton(
                onPressed: () => ref.invalidate(regionsProvider(country.code)),
                child: const Text('Try again'),
              ),
            ),
          for (final c in _cities)
            ListTile(
              minTileHeight: 48,
              leading: const Icon(Icons.location_city_rounded),
              title: Text(c.rowLabel),
              onTap: () => _pick(c.toPlace(countryName: country.name)),
            ),
          if (_loadingCities)
            const Padding(
              padding: EdgeInsets.all(16),
              child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
            ),
          if (_citiesError != null)
            ListTile(
              title: Text(friendlyError(_citiesError)),
              trailing: TextButton(
                onPressed: () => _loadCities(reset: true),
                child: const Text('Try again'),
              ),
            ),
          if (!_loadingCities &&
              _citiesError == null &&
              _cities.isEmpty &&
              regionRows.isEmpty &&
              q.isNotEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Text('No city or region matches that. Check the spelling.'),
            ),
        ],
      ),
    );
  }
}
