import 'package:flutter_test/flutter_test.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:material_ui/material_ui.dart';
import 'package:naampata_mobile/features/maps/presentation/map_preview.dart';

import '../../helpers/browse_pump.dart';

void main() {
  const consent = 'Show map · the map service may set its own cookies';

  testWidgets('no map is built before the tap; address and Google Maps link always show', (
    tester,
  ) async {
    var built = 0;
    await pumpBrowse(
      tester,
      Scaffold(
        body: MapPreview(
          address: '12 Main Blvd, Lahore',
          latitude: 31.5,
          longitude: 74.3,
          mapBuilder: (context, target, onCreated) {
            built++;
            return const SizedBox();
          },
        ),
      ),
    );
    expect(find.text('12 Main Blvd, Lahore'), findsOneWidget);
    expect(find.text('Open in Google Maps'), findsOneWidget);
    expect(find.text(consent), findsOneWidget);
    expect(find.byType(GoogleMap), findsNothing);
    expect(built, 0);

    await tester.tap(find.text(consent));
    await tester.pump();
    expect(built, 1);
    expect(find.text(consent), findsNothing);
  });

  testWidgets('a map that never loads shows the address text after the timeout', (tester) async {
    await pumpBrowse(
      tester,
      Scaffold(
        body: MapPreview(
          address: 'Gulberg, Lahore',
          latitude: 31.5,
          longitude: 74.3,
          loadTimeout: const Duration(seconds: 2),
          mapBuilder: (context, target, onCreated) => const SizedBox(),
        ),
      ),
    );
    await tester.tap(find.text(consent));
    await tester.pump(const Duration(seconds: 3));
    expect(find.text('The map could not load. Here is the address.'), findsOneWidget);
    expect(find.text('Gulberg, Lahore'), findsOneWidget);
  });

  testWidgets('without a pin (home-based) there is no map button at all', (tester) async {
    await pumpBrowse(tester, const Scaffold(body: MapPreview(address: 'Gulberg, Lahore')));
    expect(find.text(consent), findsNothing);
    expect(find.text('Open in Google Maps'), findsOneWidget);
  });

  test('external link searches the address text; a plus code is never used', () {
    const p = MapPreview(address: 'Gulberg, Lahore');
    expect(p.externalUri.queryParameters['query'], 'Gulberg, Lahore');
    expect(p.externalUri.host, 'www.google.com');
    const c = MapPreview(address: '', latitude: 1.5, longitude: 2.5);
    expect(c.externalUri.queryParameters['query'], '1.5,2.5');
  });
}
