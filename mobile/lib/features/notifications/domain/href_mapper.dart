/// Maps the WEBSITE path stored in a notification (`href`) to a route that
/// exists in the app. Pure and unit-tested. Returns `null` when the target has
/// no screen in the app (owner dashboard, appeals, unknown): the caller then
/// simply stays on the notification.
String? nativeRouteForHref(String? href) {
  var raw = href?.trim() ?? '';
  if (raw.isEmpty) return null;

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    final uri = Uri.tryParse(raw);
    if (uri == null) return null;
    final host = uri.host.toLowerCase();
    if (host != 'naampata.com' && !host.endsWith('.naampata.com')) return null;
    raw = uri.path;
  }
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;

  // Query and fragment never matter for routing.
  final cut = raw.indexOf(RegExp(r'[?#]'));
  var path = cut >= 0 ? raw.substring(0, cut) : raw;
  while (path.length > 1 && path.endsWith('/')) {
    path = path.substring(0, path.length - 1);
  }
  final seg = path.split('/').where((s) => s.isNotEmpty).toList();
  if (seg.isEmpty) return null;

  switch (seg.first) {
    case 'account':
      return _account(seg);
    case 'support':
      if (seg.length == 1) return '/support';
      if (seg.length == 2 && _plainId.hasMatch(seg[1])) return '/support/${seg[1]}';
      return null;
    case 'contact':
      return '/support/new';
    case 'business':
      // `/business/<slug>` is already native; `/business/posts` etc. are the
      // owner area of the website.
      if (seg.length == 2 && !_ownerAreas.contains(seg[1])) return '/business/${seg[1]}';
      return null;
  }

  // Public business page: `/{country}/{city}/{slug}`.
  if (seg.length == 3 && RegExp(r'^[a-z]{2}$').hasMatch(seg[0])) {
    return '/business/${seg[2]}';
  }
  return null;
}

final _plainId = RegExp(r'^[A-Za-z0-9_-]+$');
const _ownerAreas = {'posts', 'requests', 'followers', 'dashboard', 'settings'};

String? _account(List<String> seg) {
  if (seg.length == 1) return '/profile';
  switch (seg[1]) {
    case 'reviews':
      return '/account/reviews';
    case 'messages':
      return '/chat';
    case 'requests':
      return '/requests';
    case 'saved':
      return '/saved';
    case 'following':
      return '/following';
    case 'security':
      return '/settings/security';
    case 'notifications':
      return '/settings/notifications';
    case 'history':
      return '/settings/activity';
    case 'settings':
      return '/settings';
    case 'profile':
      return '/profile/edit';
    case 'support':
      return '/support';
    default:
      // `/account/business/*` (owner tools), appeals, affiliate...: not in the app.
      return null;
  }
}
