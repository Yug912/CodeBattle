/**
 * Starting points for test generators. A generator reads the test number i (1, 2, 3, …) from stdin and
 * prints ONE test input. Seeding the RNG with i makes every test reproducible.
 * Convention used by every template: tests 1–3 are tiny edge cases, every 5th test is max size, the rest random.
 * Tests are capped at 256 KB, so "max size" here is ~20 000 numbers.
 */
const CPP_HEAD = `#include <bits/stdc++.h>
using namespace std;

// Test generator: reads the test number i and prints ONE test input.
// Same i -> same test (the random seed is i). Tests 1-3 tiny, every 5th test max size.
int main() {
    int i; cin >> i;
    mt19937_64 rng(i);
    auto rnd = [&](long long lo, long long hi) { return uniform_int_distribution<long long>(lo, hi)(rng); };
`;
const PY_HEAD = `import random, sys

# Test generator: reads the test number i and prints ONE test input.
# Same i -> same test (the random seed is i). Tests 1-3 tiny, every 5th test max size.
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
    cpp: `${CPP_HEAD}    int n = i <= 3 ? i : (i % 5 == 0 ? 20000 : rnd(1, 1000));
    cout << n << "\\n";
    for (int k = 0; k < n; k++) cout << rnd(-1000000000, 1000000000) << (k + 1 < n ? ' ' : '\\n');
}
`,
    python: `${PY_HEAD}n = i if i <= 3 else (20000 if i % 5 == 0 else random.randint(1, 1000))
print(n)
print(*(random.randint(-10**9, 10**9) for _ in range(n)))
`,
  },
  pair: {
    cpp: `${CPP_HEAD}    long long hi = i <= 3 ? 10 : (i % 5 == 0 ? 1000000000000000000LL : 1000000);
    cout << rnd(1, hi) << ' ' << rnd(1, hi) << "\\n";
}
`,
    python: `${PY_HEAD}hi = 10 if i <= 3 else (10**18 if i % 5 == 0 else 10**6)
print(random.randint(1, hi), random.randint(1, hi))
`,
  },
  string: {
    cpp: `${CPP_HEAD}    int n = i <= 3 ? i : (i % 5 == 0 ? 200000 : rnd(1, 1000));
    string abc = i % 2 ? "ab" : "abcdefghijklmnopqrstuvwxyz";   // small alphabets give more repeats
    string s(n, 'a');
    for (auto &c : s) c = abc[rnd(0, abc.size() - 1)];
    cout << s << "\\n";
}
`,
    python: `${PY_HEAD}n = i if i <= 3 else (200000 if i % 5 == 0 else random.randint(1, 1000))
abc = "ab" if i % 2 else "abcdefghijklmnopqrstuvwxyz"  # small alphabets give more repeats
print("".join(random.choice(abc) for _ in range(n)))
`,
  },
  grid: {
    cpp: `${CPP_HEAD}    int R = i <= 3 ? i : (i % 5 == 0 ? 400 : rnd(1, 50)), C = i <= 3 ? i : (i % 5 == 0 ? 400 : rnd(1, 50));
    int wall = rnd(0, 40);   // % of walls
    cout << R << ' ' << C << "\\n";
    for (int r = 0; r < R; r++) {
        for (int c = 0; c < C; c++) cout << (rnd(1, 100) <= wall ? '#' : '.');
        cout << "\\n";
    }
}
`,
    python: `${PY_HEAD}R, C = (i, i) if i <= 3 else ((400, 400) if i % 5 == 0 else (random.randint(1, 50), random.randint(1, 50)))
wall = random.randint(0, 40)  # % of walls
print(R, C)
for _ in range(R):
    print("".join("#" if random.randint(1, 100) <= wall else "." for _ in range(C)))
`,
  },
  tree: {
    cpp: `${CPP_HEAD}    int n = i <= 3 ? i : (i % 5 == 0 ? 15000 : rnd(2, 1000));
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
    python: `${PY_HEAD}n = i if i <= 3 else (15000 if i % 5 == 0 else random.randint(2, 1000))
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
const i = Number(require('fs').readFileSync(0, 'utf8').trim());
let seed = i * 2654435761 % 4294967296;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const rnd = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

const n = i <= 3 ? i : (i % 5 === 0 ? 20000 : rnd(1, 1000));
console.log(n);
console.log(Array.from({ length: n }, () => rnd(-1e9, 1e9)).join(' '));
`,
  java: `import java.util.*;

// Test generator: reads the test number i and prints ONE test input.
// Tests 1-3 tiny, every 5th test max size. (Seeded RNG so the same i gives the same test.)
public class Main {
    public static void main(String[] args) {
        int i = new Scanner(System.in).nextInt();
        Random rng = new Random(i);
        int n = i <= 3 ? i : (i % 5 == 0 ? 20000 : 1 + rng.nextInt(1000));
        StringBuilder sb = new StringBuilder().append(n).append('\\n');
        for (int k = 0; k < n; k++) sb.append(rng.nextInt(2_000_000_001) - 1_000_000_000).append(k + 1 < n ? ' ' : '\\n');
        System.out.print(sb);
    }
}
`,
};

/** Template code for a kind in a language (Java/JavaScript only have the array template). */
export function generatorTemplate(kind, language) {
  return T[kind]?.[language] ?? OTHER[language] ?? T.array.cpp;
}
