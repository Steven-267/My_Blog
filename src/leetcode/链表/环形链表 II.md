---
title: 环形链表 II，怎样找到环的入口？
date: 2025-07-24
added: 2024-12-05
written: 2024-12-02
column: 算法笔记
art: algorithm
description: 从第一次相遇的位置，推导走到环入口还需要几步。
revised: 2026-12-15
category:
- 算法
tag:
- 链表
- 快慢指针
- LeetCode
---

# 环形链表 II

#### 题目描述

给定一个链表的头节点 `head`，返回链表开始入环的第一个节点。如果链表无环，则返回 `null`。

沿着 `next` 走，如果回到已经访问过的节点，就存在环。无环的非空链表只有尾节点的 `next` 是 `null`。节点值相同并不代表节点相同，判断时要比较引用。

下面的 `pos` 是尾节点连接的下标，从 0 开始计数，`-1` 代表尾节点没有后继。它只用于构造样例，函数实际接收的参数只有 `head`。

---

#### 示例

**示例 1：**
```
输入：head = [3,2,0,-4], pos = 1
输出：下标 1 的节点，值为 2
解释：尾节点指向下标 1 的节点，函数返回该节点本身。
```

**示例 2：**
```
输入：head = [1,2], pos = 0
输出：下标 0 的节点，值为 1
解释：尾节点指向头节点，环入口就是头节点。
```

**示例 3：**
```
输入：head = [1], pos = -1
输出：null
解释：链表中没有环。
```

---

### 解题思路

#### 为什么快慢指针一定会相遇？

两根指针都从头节点出发，慢指针每轮走一步，快指针走两步。先移动再比较，避免刚出发时把头节点当成相遇点。

- 如果无环，迟早会遇到 `fast == null` 或 `fast.next == null`，这时可以停止。
- 如果有环，慢指针进环时，快指针也已经在环里了。假设环长为 `b`，两者的相对位置每轮改变一格。最多再走 `b` 轮，它们就会落在同一节点。

只有一个节点也可能有环。让它的 `next` 指向自己，两根指针走完第一轮就会相遇。

#### 相遇点怎样带我们回到入口？

设从头节点到入口要走 `a` 步，相遇时慢指针走了 `s` 步，快指针走了 `2s` 步。两根指针从同一位置出发，又停在同一位置，多走的路程一定是整数圈。所以 `2s - s = n × b`，也就是 `s` 恰好是环长的整数倍。

让一根新指针从头节点出发，慢指针留在相遇点，两者每轮各走一步。走完 `a` 步时，新指针刚好到达入口。慢指针从起点算共走了 `s + a` 步，相当于先走 `a` 步到达入口，再绕 `n` 圈，也停在入口。

在此之前，新指针一直在环外，慢指针一直在环内，所以入口就是它们第一次相遇的位置。如果头节点本来就是入口，`a = 0`，第二阶段无需再走。

以示例 1 为例，慢指针从 `3` 走过 `2 → 0 → -4`，快指针也停在 `-4`。让新指针从 `3` 出发，两者各走一步，就会在值为 `2` 的节点相遇。

---

### 代码实现

```java
public class LinkedListCycle {
    public ListNode detectCycle(ListNode head) {
        // 使用快慢指针
        if (head == null || head.next == null) {
            return null;  // 空链表或头节点没有后继
        }

        ListNode slow = head;  // 慢指针
        ListNode fast = head;  // 快指针

        // 步骤 1：找出快慢指针相遇点
        while (fast != null && fast.next != null) {
            slow = slow.next;        // 慢指针每次移动一步
            fast = fast.next.next;   // 快指针每次移动两步

            if (slow == fast) {
                // 步骤 2：快慢指针相遇，找环的入口
                ListNode entry = head;  // 新的指针从头开始
                while (entry != slow) {
                    entry = entry.next;
                    slow = slow.next;
                }
                return entry;  // 返回环的入口节点
            }
        }

        return null;  // 快指针到达链表末尾，说明没有环
    }

    public static void main(String[] args) {
        // 测试用例
        LinkedListCycle solution = new LinkedListCycle();

        // 构造链表 [3, 2, 0, -4] 并创建环
        ListNode head1 = new ListNode(3);
        ListNode node1 = new ListNode(2);
        ListNode node2 = new ListNode(0);
        ListNode node3 = new ListNode(-4);
        head1.next = node1;
        node1.next = node2;
        node2.next = node3;
        node3.next = node1;  // 环形成了，从 -4 指向 2

        ListNode result = solution.detectCycle(head1);
        System.out.println(result.val);  // 输出环的入口节点的值，即 2

        // 构造链表 [1, 2] 并创建环
        ListNode head2 = new ListNode(1);
        ListNode node4 = new ListNode(2);
        head2.next = node4;
        node4.next = head2;  // 环形成了，从 2 指向 1

        result = solution.detectCycle(head2);
        System.out.println(result.val);  // 输出环的入口节点的值，即 1

        // 构造链表 [1]，没有环
        ListNode head3 = new ListNode(1);
        result = solution.detectCycle(head3);
        System.out.println(result);  // 输出 null
    }
}

// 定义链表节点
class ListNode {
    int val;
    ListNode next;
    ListNode(int x) { val = x; }
}
```

---

### 代码详解

1. **初始化**：
    - 创建两个指针：`slow`（慢指针）和 `fast`（快指针），都指向链表头节点。

2. **循环遍历**：
    - **快指针**每次移动两步，**慢指针**每次移动一步。
    - 如果快指针和慢指针相遇，则说明链表中有环，进入步骤 3 寻找环的入口。
    - 如果快指针走到链表末尾，则说明链表无环，返回 `null`。

3. **寻找环的入口**：
    - 在快慢指针相遇后，从链表头结点开始，设置一个新的指针 `entry`，并与慢指针一起每次走一步，直到它们相遇。相遇时，`entry` 就是环的入口节点。

4. **测试用例**：
    - 测试了三种情况：
        - **有环**：构造链表 `3 -> 2 -> 0 -> -4` 并形成环，入口节点是 `2`。
        - **有环**：构造链表 `1 -> 2 -> 1` 并形成环，入口节点是 `1`。
        - **无环**：构造链表 `1`，无环。

---

### 时间复杂度和空间复杂度

设链表有 `n` 个不同节点。无环时，快指针最多走到末尾。有环时，慢指针经过入环前的路径，再走至多一圈就能与快指针相遇。第二阶段只需再走入环前那段路的长度。总时间复杂度为 `O(n)`，只使用固定数量的指针，额外空间为 `O(1)`。
