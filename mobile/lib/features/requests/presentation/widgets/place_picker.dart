import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/errors/api_exception.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../shared/widgets/widgets.dart';
import '../../data/request_repository.dart';
import '../../domain/request_models.dart';
import '../requests_providers.dart';

/// Where do you need it: country, scope (cities / whole country / worldwide),
/// up to 3 cities found through the places API, and a radius for one city.
class PlacePicker extends ConsumerStatefulWidget {
  const PlacePicker({super.key, required this.value, required this.onChanged, this.errorText});

  final PlaceSelection value;
  final ValueChanged<PlaceSelection> onChanged;
  final String? errorText;

  @override
  ConsumerState<PlacePicker> createState() => _PlacePickerState();
}

class _PlacePickerState extends ConsumerState<PlacePicker> {
  final _search = TextEditingController();
  Timer? _debounce;
  List<CityRef> _results = const [];
  bool _loading = false;
  Object? _error;
  int _seq = 0;

  PlaceSelection get v => widget.value;

  @override
  void initState() {
    super.initState();
    if ((v.countryCode ?? '').isNotEmpty && v.scope == RequestScope.local) _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onQuery(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), _load);
  }

  Future<void> _load() async {
    final code = v.countryCode;
    if (code == null || code.isEmpty) return;
    final seq = ++_seq;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final r = await ref.read(requestRepositoryProvider).cities(code, q: _search.text.trim());
      if (mounted && seq == _seq) setState(() => _results = r);
    } catch (e) {
      if (mounted && seq == _seq) setState(() => _error = e);
    } finally {
      if (mounted && seq == _seq) setState(() => _loading = false);
    }
  }

  void _setCountry(String? code) {
    if (code == null) return;
    _search.clear();
    widget.onChanged(v.copyWith(countryCode: code, cities: const []));
    // The parent rebuilds us with the new country; load after that frame.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        setState(() => _results = const []);
        _load();
      }
    });
  }

  void _toggleCity(CityRef c) {
    final has = v.cities.any((x) => x.id == c.id);
    if (has) {
      widget.onChanged(
        v.copyWith(
          cities: [
            for (final x in v.cities)
              if (x.id != c.id) x,
          ],
        ),
      );
    } else if (v.cities.length < RequestValidation.maxCities) {
      widget.onChanged(v.copyWith(cities: [...v.cities, c]));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final countries = ref.watch(countriesProvider);
    final countryName = countries.value?.where((c) => c.code == v.countryCode).firstOrNull?.name;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text.rich(
          TextSpan(
            text: 'Where do you need it?',
            style: t.labelLarge,
            children: const [
              TextSpan(
                text: ' *',
                style: TextStyle(color: AppColors.brand600),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        countries.when(
          loading: () => const Skeleton(height: 48),
          error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(countriesProvider)),
          data: (list) => DropdownButtonFormField<String>(
            initialValue: list.any((c) => c.code == v.countryCode) ? v.countryCode : null,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Country'),
            items: [
              for (final c in list)
                DropdownMenuItem(
                  value: c.code,
                  child: Text(c.name, overflow: TextOverflow.ellipsis),
                ),
            ],
            onChanged: _setCountry,
          ),
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            ChoiceChip(
              label: const Text('Cities'),
              selected: v.scope == RequestScope.local,
              onSelected: (_) => widget.onChanged(v.copyWith(scope: RequestScope.local)),
            ),
            if ((v.countryCode ?? '').isNotEmpty)
              ChoiceChip(
                label: Text('Anywhere in ${countryName ?? v.countryCode}'),
                selected: v.scope == RequestScope.national,
                onSelected: (_) => widget.onChanged(v.copyWith(scope: RequestScope.national)),
              ),
            ChoiceChip(
              label: const Text('Worldwide'),
              selected: v.scope == RequestScope.international,
              onSelected: (_) => widget.onChanged(v.copyWith(scope: RequestScope.international)),
            ),
          ],
        ),
        if (v.scope == RequestScope.local) ...[
          const SizedBox(height: 12),
          if (v.cities.isNotEmpty)
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final c in v.cities)
                  InputChip(
                    label: Text(c.name),
                    onDeleted: () => _toggleCity(c),
                    deleteButtonTooltipMessage: 'Remove ${c.name}',
                  ),
              ],
            ),
          if ((v.countryCode ?? '').isEmpty)
            Text(
              'Choose a country first, then pick up to ${RequestValidation.maxCities} cities.',
              style: t.bodySmall?.copyWith(color: AppColors.muted),
            )
          else ...[
            const SizedBox(height: 8),
            AppTextField(
              label: 'Search cities',
              controller: _search,
              prefixIcon: Icons.search,
              onChanged: _onQuery,
              textInputAction: TextInputAction.search,
            ),
            const SizedBox(height: 4),
            if (_loading) const LinearProgressIndicator(minHeight: 2),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        friendlyError(_error),
                        style: const TextStyle(color: AppColors.danger),
                      ),
                    ),
                    TextButton(onPressed: _load, child: const Text('Try again')),
                  ],
                ),
              ),
            if (!_loading && _error == null && _results.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Text(
                  'No cities found.',
                  style: t.bodySmall?.copyWith(color: AppColors.muted),
                ),
              ),
            for (final c in _results)
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: Text(c.name),
                subtitle: c.region == null ? null : Text(c.region!),
                value: v.cities.any((x) => x.id == c.id),
                onChanged:
                    (!v.cities.any((x) => x.id == c.id) &&
                        v.cities.length >= RequestValidation.maxCities)
                    ? null
                    : (_) => _toggleCity(c),
              ),
          ],
          if (v.cities.length == 1) ...[
            const SizedBox(height: 8),
            DropdownButtonFormField<int>(
              initialValue: v.radiusKm,
              decoration: const InputDecoration(labelText: 'Radius'),
              items: [
                for (final r in const [1, 5, 10, 25, 50])
                  DropdownMenuItem(value: r, child: Text('$r km')),
              ],
              onChanged: (r) => widget.onChanged(v.copyWith(radiusKm: r)),
            ),
          ],
        ],
        if (widget.errorText != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              widget.errorText!,
              style: const TextStyle(color: AppColors.danger, fontSize: 12),
            ),
          ),
      ],
    );
  }
}
