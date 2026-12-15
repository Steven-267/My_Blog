---
date: 2026-12-15
series: 编程实验
reviewMonth: "2026-06"
column: 后端开发
art: algorithm
title: 改了 HashMap 的键，为什么拿同一个对象也查不到？
description: 把列表里的 1 改成 17，两个键落在同一个桶里，get 却返回了 null。用一段 Java 实验观察 HashMap 何时才会比较对象引用。
category:
  - 后端
tag:
  - 编程实验
  - Java
  - HashMap
  - 集合
author: Steven267
isOriginal: true
---

假设你要缓存一批商品的报价。查询条件是一组商品 ID，顺序也有意义，拿一个 `List<Integer>` 当键看起来很合适。第一批查完了，下一批只换其中一个商品，顺手改一下列表就能复用。

这时再去查缓存，会碰到一件怪事。遍历能看到那条记录，拿着刚才放进去的对象去 `get`，却查不到。更有意思的是，**即使两次查找都落在同一个桶里，这件事照样会发生。**

## 只改一个数字

把下面的代码存成 `HashKey.java`，用 JDK 11 或 17 执行 `java HashKey.java`。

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

在 OpenJDK 11 和 17 上，我拿到了相同的输出。

```text
null
false
true [17] old
2
new
old
```

前三行放在一起看。第一行还可以怀疑缓存值本来就是 `null`，第二行的 `false` 说明连键也没找到。第三行却告诉我们，遍历拿到的键和手里的 `key` 是同一个对象，而且值 `old` 还在。

先说清楚这个实验的边界。[Java 的 Map 文档](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Map.html)明确提醒，如果一个对象还在充当键，就去修改会影响 `equals` 比较结果的状态，后续行为没有保证。下面追的是这段代码在具体实现里的执行过程。

## 为什么偏偏改成 17？

为了让前后两次查找都去同一个地方。先按 [List 的哈希算法](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/List.html#hashCode()) 算一下。初始值是 1，每遇到一个元素，把当前值乘以 31 再加上元素的哈希值。这里列表只有一个整数，算起来很简单。

| 列表 | 列表的哈希值 | HashMap 混合后的哈希值 | 桶下标 |
| --- | --- | --- | --- |
| `[1]` | 31 + 1 = 32 | 32 | 0 |
| `[17]` | 31 + 17 = 48 | 48 | 0 |

这里的 HashMap 用默认构造方法创建，第一次放入数据时分配了 16 个桶。[混合哈希的计算](https://github.com/openjdk/jdk17u/blob/jdk-17.0.21%2B9/src/java.base/share/classes/java/util/HashMap.java#L336-L339) 是 `h ^ (h >>> 16)`。32 和 48 的高 16 位都是零，所以数值没变。选桶只看低 4 位，`32 & 15` 和 `48 & 15` 恰好都是零。

那为什么还找不到？关键在[查找第一个节点时的判断顺序](https://github.com/openjdk/jdk17u/blob/jdk-17.0.21%2B9/src/java.base/share/classes/java/util/HashMap.java#L565-L582)。

1. 找到第 0 号桶。
2. 比较节点里保存的完整哈希值和本次算出来的哈希值。
3. 两者相等，才比较对象引用，必要时再调用 `equals`。

放入时，节点保存了整数 32 和指向列表的引用。修改列表后，顺着引用看到的内容已经变成 `[17]`，当初存下的整数仍然是 32。查找时算出了 48，在第二步就跳过了这个节点。你期待的 `k == key` 根本没机会执行。

这也解释了遍历为什么还能读到它。遍历直接访问表里已有的节点，不需要拿你传来的键重新算一遍哈希值。所以遍历适合用来比对现场，不能用它来证明按键查询一定正常。

## 再 put 一次会怎样？

看输出的后三行。第二次 `put` 也得先[判断有没有旧记录](https://github.com/openjdk/jdk17u/blob/jdk-17.0.21%2B9/src/java.base/share/classes/java/util/HashMap.java#L625-L655)。同样的原因让它错过了原节点，于是又加了一个，`size()` 变成了 2。

此时两个节点的键指向同一个列表，保存的哈希值却一个是 32，一个是 48。列表里装着 17 时，查到 `new`。把它改回 1，又能查到 `old`。这就是为什么补写缓存有时看起来修好了问题，旧值却能再次出现。

把列表换成自定义的 Java 类，道理也一样。比如订单对象只用订单号判断相等，哈希值也只取决于订单号，那么修改备注不会触发这个问题。可如果后来把订单状态也算进了 `equals` 和 `hashCode`，一次普通的状态更新就可能让缓存失效。排查时要先看究竟有哪些字段参与了这两个方法。

## 把当时的查询条件留下来

前面特意给 `key` 加了 `final`，它只限制变量重新赋值。换成 [Collections.unmodifiableList](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Collections.html#unmodifiableList(java.util.List)) 也有个容易忽略的细节。通过这个视图不能改列表，原来的代码却仍然能改，视图也会跟着变。

对这组不含 `null` 的整数 ID，可以在写入前用 [List.copyOf](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/List.html#copyOf(java.util.Collection)) 留下一份快照。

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

这次最后一行的 `null` 正合预期。商品 17 的报价还没查过，商品 1 的报价也没有丢。

如果列表里放的是会变的商品对象，`copyOf` 仍然会保留对这些对象的引用。可以先提取稳定的商品 ID。如果报价还取决于数量，就把 ID 和数量一起存成不可变的明细。下次再复用查询对象时，缓存里留下的依然是当初那笔报价对应的条件。
