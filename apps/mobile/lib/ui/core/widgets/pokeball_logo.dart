import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../theme/pokedex_tokens.g.dart';

/// Logotipo Pokébola vectorizado fiel al SVG de `apps/frontend/index.html`.
class PokeballLogo extends StatelessWidget {
  const PokeballLogo({super.key, this.size = 32});

  final double size;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: DecoratedBox(
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: PokedexDesignTokensData.accentRed.withValues(alpha: 0.35),
              blurRadius: 10,
              spreadRadius: 0.5,
            ),
          ],
        ),
        child: CustomPaint(
          painter: _PokeballPainter(),
          size: Size.square(size),
        ),
      ),
    );
  }
}

class _PokeballPainter extends CustomPainter {
  static const Color _ringRed = PokedexDesignTokensData.accentRed;
  static const Color _baseDark = Color(0xFF111827);

  @override
  void paint(Canvas canvas, Size size) {
    final side = math.min(size.width, size.height);
    final scale = side / 100.0;
    final center = Offset(size.width / 2, size.height / 2);

    canvas.save();
    canvas.translate(center.dx - side / 2, center.dy - side / 2);
    canvas.scale(scale, scale);

    final c = const Offset(50, 50);

    // Fondo oscuro completo (hemisferio inferior).
    canvas.drawCircle(c, 46, Paint()..color = _baseDark);

    // Hemisferio superior rojo.
    final topRect = Rect.fromCircle(center: c, radius: 46);
    canvas.drawArc(topRect, math.pi, math.pi, true, Paint()..color = _ringRed);

    // Anillo exterior rojo.
    canvas.drawCircle(
      c,
      46,
      Paint()
        ..color = _ringRed
        ..style = PaintingStyle.stroke
        ..strokeWidth = 8,
    );

    // Barra horizontal central.
    final bandPaint = Paint()
      ..color = _ringRed
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(const Offset(4, 50), const Offset(32, 50), bandPaint);
    canvas.drawLine(const Offset(68, 50), const Offset(96, 50), bandPaint);

    // Botón central.
    canvas.drawCircle(c, 16, Paint()..color = _baseDark);
    canvas.drawCircle(
      c,
      16,
      Paint()
        ..color = _ringRed
        ..style = PaintingStyle.stroke
        ..strokeWidth = 6,
    );
    canvas.drawCircle(c, 8, Paint()..color = Colors.white);

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
