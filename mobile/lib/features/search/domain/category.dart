/// `GET /categories` tree node.
class CategoryNode {
  const CategoryNode({
    required this.id,
    required this.name,
    this.parentId,
    this.slug,
    this.sortOrder = 0,
    this.children = const [],
  });

  final String id;
  final String name;
  final String? parentId;
  final String? slug;
  final int sortOrder;
  final List<CategoryNode> children;

  factory CategoryNode.fromJson(Map<String, dynamic> j) => CategoryNode(
    id: '${j['id'] ?? ''}',
    name: '${j['name'] ?? ''}',
    parentId: j['parentId'] as String?,
    slug: j['slug'] as String?,
    sortOrder: (j['sortOrder'] as num?)?.toInt() ?? 0,
    children: j['children'] is List
        ? (j['children'] as List)
              .whereType<Map>()
              .map((e) => CategoryNode.fromJson(Map<String, dynamic>.from(e)))
              .toList()
        : const [],
  );
}

/// Flattened lookup over the tree.
class CategoryTree {
  CategoryTree(this.roots) {
    void walk(CategoryNode n, List<String> path) {
      final here = [...path, n.name];
      _byId[n.id] = n;
      _paths[n.id] = here;
      for (final c in n.children) {
        walk(c, here);
      }
    }

    for (final r in roots) {
      walk(r, const []);
    }
  }

  final List<CategoryNode> roots;
  final Map<String, CategoryNode> _byId = {};
  final Map<String, List<String>> _paths = {};

  CategoryNode? byId(String? id) => id == null ? null : _byId[id];

  /// `Food & Drink > Bakery` (names from the root), or null when unknown.
  String? pathOf(String? id) {
    final p = id == null ? null : _paths[id];
    return p?.join(' > ');
  }

  /// Every node with its depth-first path, for pickers.
  List<(CategoryNode, int)> flatten() {
    final out = <(CategoryNode, int)>[];
    void walk(CategoryNode n, int depth) {
      out.add((n, depth));
      for (final c in n.children) {
        walk(c, depth + 1);
      }
    }

    for (final r in roots) {
      walk(r, 0);
    }
    return out;
  }

  /// Up to [max] tiles like the web home: roots first, then children until full.
  List<CategoryNode> homeTiles({int max = 20}) {
    final sorted = [...roots]..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
    final tiles = sorted.take(max).toList();
    if (tiles.length < max) {
      for (final r in sorted) {
        for (final c in r.children) {
          if (tiles.length >= max) break;
          tiles.add(c);
        }
      }
    }
    return tiles;
  }
}
