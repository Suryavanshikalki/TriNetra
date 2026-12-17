import 'package:flutter/material.dart';

import '../../core/api_client.dart';

/// Phase 3 reels list: backend se asal reels (kind=reel ya video post).
/// In-app video player Phase 4/5 media kaam ke saath aayega; yahan
/// nakli player nahi dikhaya gaya hai, media URL sach me khulta hai
/// jab player judega.
class ReelsScreen extends StatefulWidget {
  const ReelsScreen({super.key, required this.api});
  final ApiClient api;

  @override
  State<ReelsScreen> createState() => _ReelsScreenState();
}

class _ReelsScreenState extends State<ReelsScreen> {
  late Future<List<dynamic>> _future;

  @override
  void initState() {
    super.initState();
    _future = widget.api.reels();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return Center(child: Text('रील्स नहीं आईं: ${snapshot.error}'));
        }
        final items = snapshot.data ?? const [];
        if (items.isEmpty) {
          return const Center(child: Text('अभी कोई रील नहीं है।'));
        }
        return PageView.builder(
          scrollDirection: Axis.vertical,
          itemCount: items.length,
          itemBuilder: (context, i) {
            final p = items[i] as Map<String, dynamic>;
            return Container(
              color: Colors.black,
              alignment: Alignment.bottomLeft,
              padding: const EdgeInsets.all(20),
              child: Text(
                '${p['authorName'] ?? ''}\n${p['text'] ?? ''}\n${p['mediaUrl'] ?? ''}',
                style: const TextStyle(color: Colors.white, fontSize: 18),
              ),
            );
          },
        );
      },
    );
  }
}
