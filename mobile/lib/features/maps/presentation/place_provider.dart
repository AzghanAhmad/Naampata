import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../domain/place.dart';
import '../domain/place_state.dart';

/// The chosen place, persisted in prefs. Worldwide until the user picks one.
class PlaceController extends Notifier<PlaceState> {
  @override
  PlaceState build() {
    final stored = Place.tryFromJson(ref.read(appPrefsProvider).place);
    return PlaceState(home: stored ?? Place.worldwide);
  }

  Future<void> choose(Place place) async {
    state = state.choose(place);
    await ref.read(appPrefsProvider).setPlace(place.isWorldwide ? null : place.toJson());
  }

  void widen() => state = state.widen();
  void backToMyArea() => state = state.backToMyArea();
}

final placeProvider = NotifierProvider<PlaceController, PlaceState>(PlaceController.new);

/// The place every search / listing query uses right now.
final effectivePlaceProvider = Provider<Place>((ref) => ref.watch(placeProvider).effective);
