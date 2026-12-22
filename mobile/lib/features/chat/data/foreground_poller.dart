import 'dart:async';

import 'package:flutter/widgets.dart';

/// Calls [onTick] every [interval] ONLY while the app is in the foreground
/// and the owning screen is visible. Coming back (resumed / visible again)
/// ticks once immediately, then keeps the cadence.
class ForegroundPoller with WidgetsBindingObserver {
  ForegroundPoller({required this.interval, required this.onTick});

  final Duration interval;
  final VoidCallback onTick;

  Timer? _timer;
  bool _started = false;
  bool _foreground = true;
  bool _visible = true;

  bool get isRunning => _timer != null;

  void start() {
    if (_started) return;
    _started = true;
    final binding = WidgetsBinding.instance;
    binding.addObserver(this);
    final s = binding.lifecycleState;
    _foreground = s == null || s == AppLifecycleState.resumed;
    _sync(tickNow: false);
  }

  /// `false` while another route covers the screen.
  void setVisible(bool visible) {
    if (_visible == visible) return;
    _visible = visible;
    _sync(tickNow: true);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    _sync(tickNow: true);
  }

  void _sync({required bool tickNow}) {
    final shouldRun = _started && _foreground && _visible;
    if (shouldRun && _timer == null) {
      if (tickNow) onTick();
      _timer = Timer.periodic(interval, (_) => onTick());
    } else if (!shouldRun) {
      _timer?.cancel();
      _timer = null;
    }
  }

  void dispose() {
    _timer?.cancel();
    _timer = null;
    if (_started) WidgetsBinding.instance.removeObserver(this);
    _started = false;
  }
}
