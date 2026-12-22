/// Labelled rows built from a listing's `details` JSON. Only keys the post
/// actually carries are shown; nothing is invented.
class DetailRow {
  const DetailRow(this.label, this.value, {this.link = false});
  final String label;
  final String value;

  /// The value is a web address to open in the browser.
  final bool link;
}

/// Labels of the keys the web item screens know (events, auctions and the
/// business-opportunity types).
const detailLabels = <String, String>{
  'entry': 'Entry',
  'price': 'Price to attend',
  'joinLink': 'Join link',
  'bookingLink': 'How to book',
  'reserve': 'Reserve',
  'biddingMethod': 'Bidding method',
  'startingPrice': 'Starting price',
  'biddingLink': 'Bidding link',
  'agreementLength': 'Agreement length',
  'askingPrice': 'Asking price',
  'capital': 'Capital expected',
  'deposit': 'Investment or security deposit',
  'earningModel': 'Earning model',
  'existingFranchisees': 'Existing franchisees',
  'experience': 'Experience needed',
  'feeModel': 'Fee model',
  'fee': 'Fee',
  'franchiseFee': 'Franchise fee',
  'franchiseType': 'Franchise type',
  'handover': 'Handover support',
  'included': 'What is included',
  'investmentAmount': 'Amount',
  'investmentNeeded': 'Investment needed',
  'licenceLength': 'Licence length',
  'licenceType': 'Licence type',
  'margin': 'Margin offered',
  'minSpace': 'Minimum space',
  'minimumOrder': 'Minimum order',
  'monthlyRevenue': 'Monthly revenue',
  'negotiable': 'Negotiable',
  'partnerBrings': 'Partner brings',
  'partnershipType': 'Partnership type',
  'products': 'Products',
  'profitSharing': 'Profit sharing',
  'property': 'Property',
  'reasonForSale': 'Reason for sale',
  'role': 'Role offered',
  'royalty': 'Royalty',
  'saleType': 'Sale type',
  'seeking': 'Seeking',
  'staffCount': 'Staff count',
  'support': 'Support provided',
  'totalInvestment': 'Total investment',
  'whatLicensed': 'What is licensed',
  'willSell': 'What they will sell',
  'workMode': 'Work mode',
  'yearsInOperation': 'Years in operation',
};

/// Companion keys that only qualify another value (shown with it).
const _unitSuffix = 'Unit';

/// `totalInvestment` -> `Total investment`.
String humanizeKey(String key) {
  final spaced = key
      .replaceAllMapped(RegExp(r'([a-z0-9])([A-Z])'), (m) => '${m[1]} ${m[2]}')
      .replaceAll('_', ' ')
      .trim();
  if (spaced.isEmpty) return key;
  return spaced[0].toUpperCase() + spaced.substring(1).toLowerCase();
}

bool _isUrl(String v) => RegExp(r'^https?://', caseSensitive: false).hasMatch(v.trim());

List<DetailRow> buildDetailRows(Map<String, dynamic> details) {
  final rows = <DetailRow>[];
  for (final e in details.entries) {
    final key = e.key;
    if (key.endsWith(_unitSuffix) &&
        details.containsKey(key.substring(0, key.length - _unitSuffix.length))) {
      continue; // folded into its value below
    }
    final v = e.value;
    String? text;
    if (v is String) {
      text = v.trim();
    } else if (v is bool) {
      text = v ? 'Yes' : 'No';
    } else if (v is num) {
      text = '$v';
    } else if (v is List) {
      text = v.where((x) => x != null && '$x'.trim().isNotEmpty).map((x) => '$x').join(', ');
    }
    if (text == null || text.isEmpty) continue;
    final unit = details['$key$_unitSuffix'];
    if (unit is String && unit.trim().isNotEmpty) text = '$text ${unit.trim()}';
    rows.add(DetailRow(detailLabels[key] ?? humanizeKey(key), text, link: _isUrl(text)));
  }
  return rows;
}
