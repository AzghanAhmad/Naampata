import 'place.dart';

/// The remembered place ("my area") plus an optional temporary widened view.
class PlaceState {
  const PlaceState({this.home = Place.worldwide, this.viewing});

  final Place home;

  /// Set by "Widen to ..."; cleared by "Back to my area".
  final Place? viewing;

  Place get effective => viewing ?? home;
  bool get isWidened => viewing != null && viewing != home;

  PlaceState widen() {
    final next = effective.wider;
    return next == null ? this : PlaceState(home: home, viewing: next);
  }

  PlaceState backToMyArea() => PlaceState(home: home);
  PlaceState choose(Place place) => PlaceState(home: place);
}
