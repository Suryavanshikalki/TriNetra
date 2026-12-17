import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import 'create_post_screen.dart';

/// Phase 3 feed: real posts from backend -> Appwrite.
/// Error sach dikhta hai, nakli post nahi.
class FeedScreen extends StatefulWidget {
  const FeedScreen({super.key, required this.api});
  final ApiClient api;

  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  late Future<List<dynamic>> _future;

  @override
  void initState() {
    super.initState();
    _future = widget.api.feed();
  }

  void _reload() => setState(() => _future = widget.api.feed());

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: FutureBuilder<List<dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(child: Text('फ़ीड नहीं आई: ${snapshot.error}'));
          }
          final posts = snapshot.data ?? const [];
          if (posts.isEmpty) {
            return const Center(child: Text('अभी कोई पोस्ट नहीं है। पहली पोस्ट तुम करो।'));
          }
          return RefreshIndicator(
            onRefresh: () async => _reload(),
            child: ListView.builder(
              itemCount: posts.length,
              itemBuilder: (context, i) {
                final p = posts[i] as Map<String, dynamic>;
                return Card(
                  margin: const EdgeInsets.all(8),
                  child: ListTile(
                    title: Text('${p['authorName'] ?? ''}'),
                    subtitle: Text('${p['text'] ?? ''}'
                        '${(p['location'] ?? '').toString().isEmpty ? '' : '\n📍 ${p['location']}'}'),
                    trailing: IconButton(
                      icon: const Icon(Icons.favorite_border),
                      onPressed: () async {
                        try {
                          await widget.api.react(p['id'].toString(), 'love');
                          if (context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('पसंद दर्ज हो गई')),
                            );
                          }
                        } catch (e) {
                          if (context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(content: Text('नहीं हुआ: $e')),
                            );
                          }
                        }
                      },
                    ),
                  ),
                );
              },
            ),
          );
        },
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () async {
          final done = await Navigator.of(context).push<bool>(
            MaterialPageRoute(builder: (_) => CreatePostScreen(api: widget.api)),
          );
          if (done == true) _reload();
        },
        child: const Icon(Icons.add),
      ),
    );
  }
}
