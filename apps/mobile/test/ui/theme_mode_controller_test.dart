import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/ui/core/theme/theme_mode_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('ThemeModeController', () {
    test('usa ThemeMode.system cuando no hay preferencia almacenada', () async {
      SharedPreferences.setMockInitialValues({});
      final controller = ThemeModeController();

      await controller.load();

      expect(controller.themeMode, ThemeMode.system);
      controller.dispose();
    });

    test('restaura el modo guardado en SharedPreferences', () async {
      SharedPreferences.setMockInitialValues({
        ThemeModeController.storageKey: 'dark',
      });
      final controller = ThemeModeController();

      await controller.load();

      expect(controller.themeMode, ThemeMode.dark);
      controller.dispose();
    });

    test('persiste cambios entre light, dark y system', () async {
      SharedPreferences.setMockInitialValues({});
      final controller = ThemeModeController();
      var notifications = 0;
      controller.addListener(() => notifications++);

      await controller.setThemeMode(ThemeMode.dark);
      expect(controller.themeMode, ThemeMode.dark);
      var prefs = await SharedPreferences.getInstance();
      expect(prefs.getString(ThemeModeController.storageKey), 'dark');

      await controller.setThemeMode(ThemeMode.light);
      expect(controller.themeMode, ThemeMode.light);
      prefs = await SharedPreferences.getInstance();
      expect(prefs.getString(ThemeModeController.storageKey), 'light');

      expect(notifications, 2);
      controller.dispose();
    });

    test('aplica fallback seguro a system ante valor corrupto', () async {
      SharedPreferences.setMockInitialValues({
        ThemeModeController.storageKey: 'invalid-mode',
      });
      final controller = ThemeModeController(initialMode: ThemeMode.dark);

      await controller.load();

      expect(controller.themeMode, ThemeMode.system);
      controller.dispose();
    });
  });
}
