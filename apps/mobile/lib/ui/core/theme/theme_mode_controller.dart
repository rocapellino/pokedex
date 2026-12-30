import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Controlador reactivo del modo de tema (`Claro`, `Oscuro`, `Sistema`) con persistencia local.
class ThemeModeController extends ChangeNotifier {
  ThemeModeController({ThemeMode initialMode = ThemeMode.system})
    : _themeMode = initialMode;

  static const String storageKey = 'pokedex_theme_mode';

  ThemeMode _themeMode;

  ThemeMode get themeMode => _themeMode;

  /// Carga la preferencia almacenada en `SharedPreferences` de forma tolerante a fallos.
  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(storageKey);
      final parsed = _parseThemeMode(saved);
      if (parsed != _themeMode) {
        _themeMode = parsed;
        notifyListeners();
      }
    } catch (_) {
      // Mantiene el modo actual en memoria si el almacenamiento no está disponible.
    }
  }

  /// Actualiza el modo de tema en memoria y lo persiste localmente.
  Future<void> setThemeMode(ThemeMode mode) async {
    if (_themeMode != mode) {
      _themeMode = mode;
      notifyListeners();
    }

    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(storageKey, _serializeThemeMode(mode));
    } catch (_) {
      // Conserva el cambio visual aunque la persistencia local falle.
    }
  }

  static ThemeMode _parseThemeMode(String? value) {
    return switch (value) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.system,
    };
  }

  static String _serializeThemeMode(ThemeMode mode) {
    return switch (mode) {
      ThemeMode.light => 'light',
      ThemeMode.dark => 'dark',
      ThemeMode.system => 'system',
    };
  }
}
