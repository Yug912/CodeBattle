/**
 * Starting points for test generators. A generator reads the test number i (1, 2, 3, …) from stdin and
 * prints ONE test input. Seeding the RNG with i makes every test reproducible.
 * Convention used by every template: tests 1–3 are tiny edge cases, every 5th test is max size, the rest random.
 * Every template starts with a LIMITS block: the author sets it to the problem's constraints, because an input
 * outside them makes the accepted solution misbehave and its outputs untrustworthy.
 * Tests are capped at 256 KB, so the default "max size" is ~20 000 numbers.
 */
const CPP_HEAD = `#include <bits/stdc++.h>
using namespace std;

// Test generator: reads the test number i and prints ONE test input.
// Same i -> same test (the random seed is i). Tests 1-3 tiny, every 5th test max size.
// IMPORTANT: set LIMITS to your problem's constraints. Inputs outside them make your
// solution misbehave, and then no tests can be trusted.
int main() {
    int i; cin >> i;
    mt19937_64 rng(i);
    auto rnd = [&](long long lo, long long hi) { return uniform_int_distribution<long long>(lo, hi)(rng); };
`;
const PY_HEAD = `import random, sys

# Test generator: reads the test number i and prints ONE test input.
# Same i -> same test (the random seed is i). Tests 1-3 tiny, every 5th test max size.
# IMPORTANT: set LIMITS to your problem's constraints. Inputs outside them make your
# solution misbehave, and then no tests can be trusted.
i = int(sys.stdin.readline())
random.seed(i)
`;

export const GENERATOR_KINDS = [
  ['array', 'Array: n, then n integers'],
  ['pair', 'Two integers a b'],
  ['string', 'One string'],
  ['grid', 'Grid of . and #'],
  ['tree', 'Tree: n, then n−1 edges'],
];

const T = {
  array: {
    cpp: `${CPP_HEAD}    // ---- LIMITS: set these to your problem's constraints ----
    const long long MAX_N = 20000;                          // 1 <= n <= MAX_N
    const long long MIN_V = -1000000000, MAX_V = 1000000000; // MIN_V <= a[k] <= MAX_V
    // ----------------------------------------------------------
    long long n = i <= 3 ? min<long long>(i, MAX_N) : (i % 5 == 0 ? MAX_N : rnd(1, min(MAX_N, 1000LL)));
    cout << n << "\\n";
    for (int k = 0; k < n; k++) cout << rnd(MIN_V, MAX_V) << (k + 1 < n ? ' ' : '\\n');
}
`,
    python: `${PY_HEAD}# ---- LIMITS: set these to your problem's constraints ----
MAX_N = 20000                         # 1 <= n <= MAX_N
MIN_V, MAX_V = -10**9, 10**9          # MIN_V <= a[k] <= MAX_V
# ----------------------------------------------------------
n = min(i, MAX_N) if i <= 3 else (MAX_N if i % 5 == 0 else random.randint(1, min(MAX_N, 1000)))
print(n)
print(*(random.randint(MIN_V, MAX_V) for _ in range(n)))
`,
  },
  pair: {
    cpp: `${CPP_HEAD}    // ---- LIMITS: set these to your problem's constraints ----
    const long long MIN_V = 1, MAX_V = 1000000000000000000LL; // MIN_V <= a, b <= MAX_V
    // ----------------------------------------------------------
    long long hi = i <= 3 ? min(MAX_V, MIN_V + 9) : (i % 5 == 0 ? MAX_V : min(MAX_V, MIN_V + 1000000));
    cout << rnd(MIN_V, hi) << ' ' << rnd(MIN_V, hi) << "\\n";
}
`,
    python: `${PY_HEAD}# ---- LIMITS: set these to your problem's constraints ----
MIN_V, MAX_V = 1, 10**18              # MIN_V <= a, b <= MAX_V
# ----------------------------------------------------------
hi = min(MAX_V, MIN_V + 9) if i <= 3 else (MAX_V if i % 5 == 0 else min(MAX_V, MIN_V + 10**6))
print(random.randint(MIN_V, hi), random.randint(MIN_V, hi))
`,
  },
  string: {
    cpp: `${CPP_HEAD}    // ---- LIMITS: set these to your problem's constraints ----
    const int MAX_LEN = 200000;                 // 1 <= |s| <= MAX_LEN
    const string LETTERS = "abcdefghijklmnopqrstuvwxyz"; // characters allowed in s
    // ----------------------------------------------------------
    int n = i <= 3 ? min(i, MAX_LEN) : (i % 5 == 0 ? MAX_LEN : (int)rnd(1, min(MAX_LEN, 1000)));
    string abc = i % 2 ? LETTERS.substr(0, 2) : LETTERS;   // small alphabets give more repeats
    string s(n, 'a');
    for (auto &c : s) c = abc[rnd(0, abc.size() - 1)];
    cout << s << "\\n";
}
`,
    python: `${PY_HEAD}# ---- LIMITS: set these to your problem's constraints ----
MAX_LEN = 200000                      # 1 <= len(s) <= MAX_LEN
LETTERS = "abcdefghijklmnopqrstuvwxyz"  # characters allowed in s
# ----------------------------------------------------------
n = min(i, MAX_LEN) if i <= 3 else (MAX_LEN if i % 5 == 0 else random.randint(1, min(MAX_LEN, 1000)))
abc = LETTERS[:2] if i % 2 else LETTERS  # small alphabets give more repeats
print("".join(random.choice(abc) for _ in range(n)))
`,
  },
  grid: {
    cpp: `${CPP_HEAD}    // ---- LIMITS: set these to your problem's constraints ----
    const int MAX_R = 400, MAX_C = 400;   // 1 <= R <= MAX_R, 1 <= C <= MAX_C
    // ----------------------------------------------------------
    int R = i <= 3 ? min(i, MAX_R) : (i % 5 == 0 ? MAX_R : (int)rnd(1, min(MAX_R, 50)));
    int C = i <= 3 ? min(i, MAX_C) : (i % 5 == 0 ? MAX_C : (int)rnd(1, min(MAX_C, 50)));
    int wall = rnd(0, 40);   // % of walls
    cout << R << ' ' << C << "\\n";
    for (int r = 0; r < R; r++) {
        for (int c = 0; c < C; c++) cout << (rnd(1, 100) <= wall ? '#' : '.');
        cout << "\\n";
    }
}
`,
    python: `${PY_HEAD}# ---- LIMITS: set these to your problem's constraints ----
MAX_R, MAX_C = 400, 400               # 1 <= R <= MAX_R, 1 <= C <= MAX_C
# ----------------------------------------------------------
if i <= 3:
    R, C = min(i, MAX_R), min(i, MAX_C)
elif i % 5 == 0:
    R, C = MAX_R, MAX_C
else:
    R, C = random.randint(1, min(MAX_R, 50)), random.randint(1, min(MAX_C, 50))
wall = random.randint(0, 40)  # % of walls
print(R, C)
for _ in range(R):
    print("".join("#" if random.randint(1, 100) <= wall else "." for _ in range(C)))
`,
  },
  tree: {
    cpp: `${CPP_HEAD}    // ---- LIMITS: set these to your problem's constraints ----
    const int MAX_N = 15000;              // 2 <= n <= MAX_N
    // ----------------------------------------------------------
    int n = i <= 3 ? min(i + 1, MAX_N) : (i % 5 == 0 ? MAX_N : (int)rnd(2, min(MAX_N, 1000)));
    vector<int> label(n);
    iota(label.begin(), label.end(), 1);
    shuffle(label.begin(), label.end(), rng);
    cout << n << "\\n";
    bool path = i % 4 == 0;   // sometimes a long path (deep recursion!)
    for (int v = 1; v < n; v++) {
        int p = path ? v - 1 : rnd(0, v - 1);
        cout << label[p] << ' ' << label[v] << "\\n";
    }
}
`,
    python: `${PY_HEAD}# ---- LIMITS: set these to your problem's constraints ----
MAX_N = 15000                         # 2 <= n <= MAX_N
# ----------------------------------------------------------
n = min(i + 1, MAX_N) if i <= 3 else (MAX_N if i % 5 == 0 else random.randint(2, min(MAX_N, 1000)))
label = list(range(1, n + 1))
random.shuffle(label)
print(n)
path = i % 4 == 0  # sometimes a long path (deep recursion!)
for v in range(1, n):
    p = v - 1 if path else random.randint(0, v - 1)
    print(label[p], label[v])
`,
  },
};

const OTHER = {
  javascript: `// Test generator: reads the test number i and prints ONE test input.
// Tests 1-3 tiny, every 5th test max size. (Seeded RNG so the same i gives the same test.)
// IMPORTANT: set LIMITS to your problem's constraints. Inputs outside them make your
// solution misbehave, and then no tests can be trusted.
const i = Number(require('fs').readFileSync(0, 'utf8').trim());
let seed = i * 2654435761 % 4294967296;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const rnd = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

// ---- LIMITS: set these to your problem's constraints ----
const MAX_N = 20000;                  // 1 <= n <= MAX_N
const MIN_V = -1e9, MAX_V = 1e9;      // MIN_V <= a[k] <= MAX_V
// ----------------------------------------------------------
const n = i <= 3 ? Math.min(i, MAX_N) : (i % 5 === 0 ? MAX_N : rnd(1, Math.min(MAX_N, 1000)));
console.log(n);
console.log(Array.from({ length: n }, () => rnd(MIN_V, MAX_V)).join(' '));
`,
  java: `import java.util.*;

// Test generator: reads the test number i and prints ONE test input.
// Tests 1-3 tiny, every 5th test max size. (Seeded RNG so the same i gives the same test.)
// IMPORTANT: set LIMITS to your problem's constraints. Inputs outside them make your
// solution misbehave, and then no tests can be trusted.
public class Main {
    // ---- LIMITS: set these to your problem's constraints ----
    static final int MAX_N = 20000;                          // 1 <= n <= MAX_N
    static final long MIN_V = -1_000_000_000L, MAX_V = 1_000_000_000L; // MIN_V <= a[k] <= MAX_V
    // ----------------------------------------------------------

    public static void main(String[] args) {
        int i = new Scanner(System.in).nextInt();
        Random rng = new Random(i);
        int n = i <= 3 ? Math.min(i, MAX_N) : (i % 5 == 0 ? MAX_N : 1 + rng.nextInt(Math.min(MAX_N, 1000)));
        StringBuilder sb = new StringBuilder().append(n).append('\\n');
        for (int k = 0; k < n; k++) {
            long v = MIN_V + (long) Math.floor(rng.nextDouble() * (MAX_V - MIN_V + 1));
            sb.append(v).append(k + 1 < n ? ' ' : '\\n');
        }
        System.out.print(sb);
    }
}
`,
};

/** Template code for a kind in a language (Java/JavaScript only have the array template). */
export function generatorTemplate(kind, language) {
  if (language === 'cpp20' || language === 'cpp23') language = 'cpp'; // same templates for every C++ standard
  return T[kind]?.[language] ?? OTHER[language] ?? T.array.cpp;
}
