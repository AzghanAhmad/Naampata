import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:flutter/foundation.dart' show Factory;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';

/// Builds the embedded map. Overridable so tests never mount a platform view.
typedef EmbeddedMapBuilder = Widget Function(
  BuildContext context,
  LatLng target,
  VoidCallback onCreated,
);

/// Address + "Open in Google Maps" always; the embedded map only after the
/// user taps "Show map" (the map service may set its own cookies).
class MapPreview extends ConsumerStatefulWidget {
  const MapPreview({
    super.key,
    required this.address,
    this.latitude,
    this.longitude,
    this.mapBuilder,
    this.loadTimeout = const Duration(seconds: 15),
  });

  /// Display address (already privacy-filtered by the caller).
  final String address;

  /// Pass null for home-based / approximate listings: no pin is ever shown.
  final double? latitude;
  final double? longitude;
  final EmbeddedMapBuilder? mapBuilder;
  final Duration loadTimeout;

  bool get canEmbed => latitude != null && longitude != null;

  /// Google Maps search link: the address text, else the coordinates.
  Uri get externalUri {
    final query = address.trim().isNotEmpty
        ? address.trim()
        : (canEmbed ? '$latitude,$longitude' : '');
    return Uri.https('www.google.com', '/maps/search/', {'api': '1', 'query': query});
  }

  @override
  ConsumerState<MapPreview> createState() => _MapPreviewState();
}

enum _MapState { idle, loading, loaded, failed }

class _MapPreviewState extends ConsumerState<MapPreview> {
  _MapState _state = _MapState.idle;
  Timer? _timer;

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _show() {
    if (!ref.read(isOnlineProvider)) {
      AppToast.show(context, "You're offline. The map needs internet.", error: true);
      return;
    }
    setState(() => _state = _MapState.loading);
    _timer?.cancel();
    _timer = Timer(widget.loadTimeout, () {
      if (mounted && _state == _MapState.loading) {
        setState(() => _state = _MapState.failed);
      }
    });
  }

  void _created() {
    _timer?.cancel();
    if (mounted) setState(() => _state = _MapState.loaded);
  }

  Widget _map() {
    final target = LatLng(widget.latitude!, widget.longitude!);
    final builder = widget.mapBuilder;
    if (builder != null) return builder(context, target, _created);
    return GoogleMap(
      initialCameraPosition: CameraPosition(target: target, zoom: 15),
      markers: {Marker(markerId: const MarkerId('business'), position: target)},
      onMapCreated: (_) => _created(),
      myLocationButtonEnabled: false,
      mapToolbarEnabled: false,
      gestureRecognizers: <Factory<OneSequenceGestureRecognizer>>{
        Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new),
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final showMap = _state == _MapState.loading || _state == _MapState.loaded;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (widget.address.trim().isNotEmpty)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.place_outlined, size: 20, color: AppColors.muted),
              const SizedBox(width: 8),
              Expanded(child: Text(widget.address, style: t.bodyMedium)),
            ],
          ),
        const SizedBox(height: 8),
        if (showMap)
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(
              height: 220,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  _map(),
                  if (_state == _MapState.loading)
                    const ColoredBox(
                      color: AppColors.slate100,
                      child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
                    ),
                ],
              ),
            ),
          ),
        if (_state == _MapState.failed) ...[
          Text(
            'The map could not load. Here is the address.',
            style: t.bodyMedium?.copyWith(color: AppColors.muted),
          ),
          TextButton(onPressed: _show, child: const Text('Try again')),
        ],
        if (_state == _MapState.idle && widget.canEmbed)
          AppButton(
            label: 'Show map · the map service may set its own cookies',
            variant: AppButtonVariant.outline,
            icon: Icons.map_outlined,
            onPressed: _show,
          ),
        const SizedBox(height: 4),
        TextButton.icon(
          onPressed: () => launchUrl(widget.externalUri, mode: LaunchMode.externalApplication),
          icon: const Icon(Icons.open_in_new_rounded, size: 18),
          label: const Text('Open in Google Maps'),
        ),
      ],
    );
  }
}
