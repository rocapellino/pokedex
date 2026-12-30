import 'dart:async';

import 'package:flutter/material.dart';

import 'config/app_config.dart';
import 'data/repositories/pokemon_repository_impl.dart';
import 'data/services/pokedex_api_client.dart';
import 'domain/repositories/pokemon_repository.dart';
import 'ui/core/theme/pokedex_theme.dart';
import 'ui/core/theme/theme_mode_controller.dart';
import 'ui/features/catalog/view_models/catalog_view_model.dart';
import 'ui/features/catalog/views/catalog_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final config = AppConfig.resolve();
  runApp(PokedexApp(apiBaseUrl: config.apiBaseUrl));
}

/// Aplicación raíz de Pokédex Mobile (Android e iOS).
class PokedexApp extends StatefulWidget {
  const PokedexApp({
    super.key,
    this.repository,
    this.apiBaseUrl,
    this.themeModeController,
  });

  final PokemonRepository? repository;
  final Uri? apiBaseUrl;
  final ThemeModeController? themeModeController;

  @override
  State<PokedexApp> createState() => _PokedexAppState();
}

class _PokedexAppState extends State<PokedexApp> {
  PokedexApiClient? _apiClient;
  late final PokemonRepository _repository;
  late final CatalogViewModel _catalogViewModel;
  late final ThemeModeController _themeModeController;
  late final bool _ownsThemeController;

  @override
  void initState() {
    super.initState();
    final injected = widget.repository;
    if (injected != null) {
      _repository = injected;
    } else {
      final baseUri = widget.apiBaseUrl ?? AppConfig.resolve().apiBaseUrl;
      final client = PokedexApiClient(baseUri: baseUri);
      _apiClient = client;
      _repository = PokemonRepositoryImpl(apiClient: client);
    }

    final injectedThemeController = widget.themeModeController;
    if (injectedThemeController != null) {
      _themeModeController = injectedThemeController;
      _ownsThemeController = false;
    } else {
      _themeModeController = ThemeModeController();
      _ownsThemeController = true;
      unawaited(_themeModeController.load());
    }

    _catalogViewModel = CatalogViewModel(repository: _repository);
  }

  @override
  void dispose() {
    _catalogViewModel.dispose();
    if (_ownsThemeController) {
      _themeModeController.dispose();
    }
    _apiClient?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _themeModeController,
      builder: (context, _) {
        return MaterialApp(
          title: 'Pokédex',
          debugShowCheckedModeBanner: false,
          theme: PokedexTheme.light(),
          darkTheme: PokedexTheme.dark(),
          themeMode: _themeModeController.themeMode,
          home: CatalogScreen(
            viewModel: _catalogViewModel,
            repository: _repository,
            themeModeController: _themeModeController,
          ),
        );
      },
    );
  }
}
