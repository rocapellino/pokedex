import 'package:flutter/material.dart';

import 'config/app_config.dart';
import 'data/repositories/pokemon_repository_impl.dart';
import 'data/services/pokedex_api_client.dart';
import 'domain/repositories/pokemon_repository.dart';
import 'ui/core/theme/pokedex_theme.dart';
import 'ui/features/catalog/view_models/catalog_view_model.dart';
import 'ui/features/catalog/views/catalog_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final config = AppConfig.resolve();
  runApp(PokedexApp(apiBaseUrl: config.apiBaseUrl));
}

/// Aplicación raíz de Pokédex Mobile (Android e iOS).
class PokedexApp extends StatefulWidget {
  const PokedexApp({super.key, this.repository, this.apiBaseUrl});

  final PokemonRepository? repository;
  final Uri? apiBaseUrl;

  @override
  State<PokedexApp> createState() => _PokedexAppState();
}

class _PokedexAppState extends State<PokedexApp> {
  PokedexApiClient? _apiClient;
  late final PokemonRepository _repository;
  late final CatalogViewModel _catalogViewModel;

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
    _catalogViewModel = CatalogViewModel(repository: _repository);
  }

  @override
  void dispose() {
    _catalogViewModel.dispose();
    _apiClient?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Pokédex',
      debugShowCheckedModeBanner: false,
      theme: PokedexTheme.light(),
      darkTheme: PokedexTheme.dark(),
      themeMode: ThemeMode.system,
      home: CatalogScreen(
        viewModel: _catalogViewModel,
        repository: _repository,
      ),
    );
  }
}
