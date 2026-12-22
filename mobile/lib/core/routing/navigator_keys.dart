import 'package:flutter/widgets.dart';

/// Root navigator: full-screen routes (business page, chat, forms) use
/// `parentNavigatorKey: rootNavigatorKey` to cover the bottom navigation.
final GlobalKey<NavigatorState> rootNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'root');
