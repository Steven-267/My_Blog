---
slug: "linked-list-cycle-ii"
title: "Find the entry point of a linked list cycle"
description: "Use the first meeting of two pointers to work out how far each must travel to reach the cycle entry."
---

## The problem

Given the head `head` of a linked list, return the first node at which the list enters a cycle. Return `null` if the list has no cycle.

A cycle exists if following `next` brings us back to a node we have already visited. In a nonempty acyclic list, only the tail has a `null` successor. Two distinct nodes may contain identical values, so compare node references.

In the examples, `pos` is the zero-based index of the node to which the tail points. A value of `-1` means the tail has no successor. We use `pos` only to construct the examples. The function receives just `head`.

## Examples

**Example 1**

```text
Input: head = [3,2,0,-4], pos = 1
Output: The node at index 1, with value 2
```

The tail points back to index `1`. The function returns that node itself.

**Example 2**

```text
Input: head = [1,2], pos = 0
Output: The node at index 0, with value 1
```

The tail points back to the head, making the head the entry point.

**Example 3**

```text
Input: head = [1], pos = -1
Output: null
```

The list has no cycle.

## Why must the fast and slow pointers meet?

Start both pointers at the head. In each round, move the slow pointer one step and the fast pointer two steps. Move before comparing them so that their shared starting position does not count as a meeting.

- In an acyclic list, eventually `fast == null` or `fast.next == null`. The search can stop.
- If a cycle exists, the fast pointer is already inside it by the time the slow pointer enters. For a cycle of length `b`, their relative position changes by one step each round. They must land on the same node within at most `b` more rounds.

Even a single node can form a cycle. If its `next` points back to itself, both pointers meet after the first round.

## How does the meeting point lead to the entry?

Let `a` be the number of steps from the head to the entry. Suppose the slow pointer has taken `s` steps at the meeting point. The fast pointer has taken `2s`.

The pointers started and finished at the same positions, so the extra distance traveled by the fast pointer must be a whole number of trips around the cycle. For some integer `n`, we have `2s - s = n × b`. In other words, `s` is an exact multiple of the cycle length.

Now start a new pointer at the head and leave the slow pointer at the meeting point. Move both one step per round.

After `a` steps, the new pointer reaches the entry. The slow pointer has traveled `s + a` steps in total. That is equivalent to traveling `a` steps to the entry and then completing `n` full trips around the cycle. It is also at the entry.

Before that moment, the new pointer is outside the cycle and the slow pointer is inside it. Their first meeting must therefore be the entry. If the head itself is the entry, `a = 0` and this second phase requires no moves.

In the first example, the slow pointer travels from `3` through `2 → 0 → -4`. The fast pointer also lands on `-4`. Start the new pointer at `3` and advance both pointers once. They meet at the node with value `2`.

## Java implementation

```java
public class LinkedListCycle {
    public ListNode detectCycle(ListNode head) {
        // Use fast and slow pointers.
        if (head == null || head.next == null) {
            return null;  // Empty list or a head with no successor
        }

        ListNode slow = head;  // Slow pointer
        ListNode fast = head;  // Fast pointer

        // Step 1. Find a meeting point in the cycle.
        while (fast != null && fast.next != null) {
            slow = slow.next;        // Move one step.
            fast = fast.next.next;   // Move two steps.

            if (slow == fast) {
                // Step 2. Find the cycle entry from the meeting point.
                ListNode entry = head;  // Start the new pointer at the head.
                while (entry != slow) {
                    entry = entry.next;
                    slow = slow.next;
                }
                return entry;  // Return the entry node itself.
            }
        }

        return null;  // The fast pointer reached the end. There is no cycle.
    }

    public static void main(String[] args) {
        // Test cases
        LinkedListCycle solution = new LinkedListCycle();

        // Build [3, 2, 0, -4] with a cycle.
        ListNode head1 = new ListNode(3);
        ListNode node1 = new ListNode(2);
        ListNode node2 = new ListNode(0);
        ListNode node3 = new ListNode(-4);
        head1.next = node1;
        node1.next = node2;
        node2.next = node3;
        node3.next = node1;  // Link -4 back to 2.

        ListNode result = solution.detectCycle(head1);
        System.out.println(result.val);  // Print the entry value, 2.

        // Build [1, 2] with a cycle.
        ListNode head2 = new ListNode(1);
        ListNode node4 = new ListNode(2);
        head2.next = node4;
        node4.next = head2;  // Link 2 back to 1.

        result = solution.detectCycle(head2);
        System.out.println(result.val);  // Print the entry value, 1.

        // Build [1] without a cycle.
        ListNode head3 = new ListNode(1);
        result = solution.detectCycle(head3);
        System.out.println(result);  // Output: null
    }
}

// Linked list node
class ListNode {
    int val;
    ListNode next;
    ListNode(int x) { val = x; }
}
```

## Reading the code

1. Initialize `slow` and `fast` at the head.
2. Move `fast` twice and `slow` once each round. If the fast pointer reaches the end, return `null`. A meeting starts the second phase.
3. Set `entry` to the head. Advance it together with `slow`, one step each, until their references match. Return `entry`.
4. The examples exercise three cases. The list `3 → 2 → 0 → -4` loops back to `2`, the list `1 → 2` loops back to `1`, and the single node `1` has no cycle.

## Complexity

Let `n` now denote the number of distinct nodes. In an acyclic list the fast pointer reaches the end. In a cyclic list the slow pointer traverses the path to the entry and at most one more lap before meeting the fast pointer. The second phase takes only as many steps as the path from the head to the entry.

The total is **`O(n)` time** and **`O(1)` extra space** for a fixed number of pointers.
