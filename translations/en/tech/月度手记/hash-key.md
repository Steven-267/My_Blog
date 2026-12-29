---
slug: hash-key
title: "Why HashMap can lose a key even when you look it up with the same object"
description: "Change a 1 in a list to 17. Both lookups land in the same bucket, but get returns null. A Java experiment shows when HashMap compares object references."
---

Suppose you want to cache a quote for a batch of products. The query is a sequence of product IDs, and their order matters, so a `List<Integer>` looks like a natural key. Once you’ve priced the first batch, the next batch differs by just one product. It’s tempting to edit the list in place and reuse it.

Then something peculiar happens. Iterating over the cache shows the entry, but `get` can’t find it with the very object you inserted. **This can happen even when both lookups land in the same bucket.**

## Change just one number

Save this as `HashKey.java` and run `java HashKey.java` with JDK 11 or 17.

```java
import java.util.*;

public class HashKey {
    public static void main(String[] args) {
        final var key = new ArrayList<>(List.of(1));
        var map = new HashMap<List<Integer>, String>();
        map.put(key, "old");

        key.set(0, 17);
        System.out.println(map.get(key));
        System.out.println(map.containsKey(key));
        map.forEach((k, v) -> System.out.println((k == key) + " " + k + " " + v));

        map.put(key, "new");
        System.out.println(map.size());
        System.out.println(map.get(key));
        key.set(0, 1);
        System.out.println(map.get(key));
    }
}
```

I got the same output on OpenJDK 11 and 17.

```text
null
false
true [17] old
2
new
old
```

Read the first three lines together. The first might mean that the cached value itself was `null`. The `false` on the second tells us that even the key couldn’t be found. Yet the third confirms that the key returned by iteration is the very same object as `key`, and its value is still `old`.

One limit of this experiment is worth spelling out. The [Java Map documentation](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Map.html) warns that a map’s behavior is unspecified if you change a key in a way that affects `equals` while it’s in the map. What follows traces how a particular implementation executes this example.

## Why change it to 17?

I wanted both lookups to go to the same place. Start with [the hash calculation for List](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/List.html#hashCode()). Begin at 1. For each element, multiply the running value by 31 and add the element’s hash code. With a single integer in each list, the arithmetic is straightforward.

| List | List hash code | Hash after HashMap spreads the bits | Bucket index |
| --- | --- | --- | --- |
| `[1]` | 31 + 1 = 32 | 32 | 0 |
| `[17]` | 31 + 17 = 48 | 48 | 0 |

This HashMap uses the default constructor. It allocates 16 buckets on the first insertion. The [hash spreading function](https://github.com/openjdk/jdk17u/blob/jdk-17.0.21%2B9/src/java.base/share/classes/java/util/HashMap.java#L336-L339) computes `h ^ (h >>> 16)`. The high 16 bits of 32 and 48 are all zero, so both numbers stay the same. Bucket selection looks only at the low 4 bits here. Both `32 & 15` and `48 & 15` equal zero.

So why does the lookup fail? The key is [the order of the checks on the first node](https://github.com/openjdk/jdk17u/blob/jdk-17.0.21%2B9/src/java.base/share/classes/java/util/HashMap.java#L565-L582).

1. Find bucket 0.
2. Compare the complete hash stored in the node with the hash computed for this lookup.
3. Only if those values match, compare object references and then call `equals` if needed.

At insertion time, the node stored the integer 32 and a reference to the list. After the edit, following that reference shows `[17]`, while the stored integer is still 32. The lookup computes 48 and skips the node at step two. The `k == key` check you might have expected never runs.

That also explains why iteration can still read the entry. It visits the nodes already in the table without recomputing a hash from a supplied key. Iteration is useful for inspecting what’s there, but it can’t tell you whether lookup by key works.

## What happens if we call put again?

Look at the last three lines of output. The second `put` also has to [check for an existing entry](https://github.com/openjdk/jdk17u/blob/jdk-17.0.21%2B9/src/java.base/share/classes/java/util/HashMap.java#L625-L655). It misses the original node for the same reason, adds another one and brings `size()` to 2.

The keys in both nodes now reference the same list. One node stores hash 32 and the other stores 48. With 17 in the list, the lookup finds `new`. Change it back to 1 and `old` becomes accessible again. This explains why repopulating a cache can look like a fix until an old value resurfaces.

The same reasoning applies to a custom Java class. Suppose an order uses only its order number for both equality and hashing. Changing a note won’t trigger this problem. If the order status later becomes part of `equals` and `hashCode`, an ordinary status update could break the cache lookup. Start by checking which fields actually contribute to those methods.

## Preserve the original query

I deliberately declared `key` as `final`. That only prevents reassignment of the variable. There’s also a subtlety in [Collections.unmodifiableList](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Collections.html#unmodifiableList(java.util.List)). The view prevents edits through the view itself, but the original code can still change the underlying list. Those changes show up in the view.

For this list of integer IDs with no `null` elements, we can use [List.copyOf](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/List.html#copyOf(java.util.Collection)) to take a snapshot before inserting the key.

```java
var ids = new ArrayList<>(List.of(1));
var cache = new HashMap<List<Integer>, String>();
var saved = List.copyOf(ids);
cache.put(saved, "old");

ids.set(0, 17);
System.out.println(cache.get(saved));      // old
System.out.println(cache.get(List.of(1))); // old
System.out.println(cache.get(ids));        // null
```

This time the `null` on the last line is exactly what we want. We haven’t looked up a quote for product 17 yet, and we still have the quote for product 1.

If the list contains mutable product objects, `copyOf` still holds references to those objects. Extract stable product IDs first. If the price depends on quantity as well, store each ID and quantity together in an immutable line item. Then the next time you reuse the query object, the cache still holds the conditions that produced the original quote.
