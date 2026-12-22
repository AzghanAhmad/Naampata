import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

enum LocationOutcome { ok, denied, deniedForever, serviceOff, failed }

class LocationResult {
  const LocationResult(this.outcome, {this.latitude, this.longitude});
  final LocationOutcome outcome;
  final double? latitude;
  final double? longitude;
}

/// Device location, asked only when the user taps "Use my location".
abstract class LocationService {
  Future<LocationResult> currentPoint();
}

class GeolocatorLocationService implements LocationService {
  @override
  Future<LocationResult> currentPoint() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        return const LocationResult(LocationOutcome.serviceOff);
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.deniedForever) {
        return const LocationResult(LocationOutcome.deniedForever);
      }
      if (permission == LocationPermission.denied) {
        return const LocationResult(LocationOutcome.denied);
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.low,
          timeLimit: Duration(seconds: 15),
        ),
      );
      return LocationResult(LocationOutcome.ok, latitude: pos.latitude, longitude: pos.longitude);
    } catch (_) {
      return const LocationResult(LocationOutcome.failed);
    }
  }
}

final locationServiceProvider = Provider<LocationService>((ref) => GeolocatorLocationService());
