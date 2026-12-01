import 'package:flutter/material.dart';

void main() {
  runApp(const NarrapanelApp());
}

class NarrapanelApp extends StatelessWidget {
  const NarrapanelApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: '叙漫',
      debugShowCheckedModeBanner: false,
      home: const Scaffold(
        body: SafeArea(
          child: Center(child: Text('叙漫 Narrapanel')),
        ),
      ),
    );
  }
}

