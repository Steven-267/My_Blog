---
slug: "discount-rule-validation"
title: "Catching the wrong discount before a promotion goes live"
description: "Three test orders expose a percentage discount that looks exactly like a fixed coupon at the threshold. Add checks in the editor and the checkout service."
---

## Preview the discount on three orders

Suppose a campaign should take ¥20 off orders of ¥100 or more. Someone accidentally selects 20% off everything. If the only test order is worth ¥100, both rules charge the customer exactly ¥80.

| Order value | ¥20 off ¥100 or more | 20% off everything |
| --- | --- | --- |
| ¥99 | ¥99 | ¥79.20 |
| ¥100 | ¥80 | ¥80 |
| ¥500 | ¥480 | ¥400 |

One order below the threshold, one exactly at it and one well above it make the difference visible to a reviewer. A real campaign also needs checks for the maximum discount per order, whether offers can be combined and the total budget.

## Validate the configuration and the actual transaction

### Safeguards in the campaign editor

#### Separate drafting, approval and publication

A campaign should pass through draft, review and publication, with a person checking each stage before the offer takes effect.

```text
Campaign setup → Business owner review → Risk or security review → Publish
```

#### Check the allowed range

Keep discounts within the product price and any preset limits.

* Show a prominent warning for discounts over 70%.
* Block submission if the discount exceeds the full product price.

#### Offer templates

Provide templates for percentage discounts, fixed savings above a spending threshold and gifts with purchase. Limiting manual input reduces the chance of a typo.

#### Ask for a second confirmation

Show a prominent confirmation dialog for high-impact changes such as unusually large discounts.

#### Roll out gradually and monitor the results

Open the promotion to a small group first. Check the results and look for anomalies before making it available to everyone.

### Safeguards in the service

#### Validate inputs on the server

This Spring Boot snippet illustrates parameter validation only. When calculating the real discount, the server should fetch the order amount and campaign rules from trusted sources, represent money in integer minor units or `BigDecimal`, and check the budget atomically when debiting it.

```java
// src/main/java/com/example/discount/service/DiscountService.java
package com.example.discount.service;

import org.springframework.stereotype.Service;

@Service
public class DiscountService {

    public void applyDiscount(double productPrice, double discountAmount, String discountType) {
        if (discountAmount <= 0) {
            throw new IllegalArgumentException("The discount amount must be positive");
        }

        if ("percentage".equals(discountType)) {
            if (discountAmount > 0.7) { // Limit the discount to 70%.
                throw new IllegalArgumentException("The discount must be 70% or less");
            }
        } else if ("threshold".equals(discountType)) {
            if (discountAmount > productPrice) {
                throw new IllegalArgumentException("The discount cannot exceed the product price");
            }
        } else {
            throw new IllegalArgumentException("Unsupported discount type");
        }

        // Apply the discount...
    }
}
```

This gives callers one place to validate the discount type and amount.

#### Monitor spending and stop the campaign when needed

Track the total value and number of discounts issued in real time. If a threshold such as the budget limit is exceeded, alert the team immediately and automatically pause the campaign.

Here is the basic idea in pseudocode.

```java
if (totalDiscountAmount > BUDGET_LIMIT) {
    sendAlert("Campaign discount budget exceeded");
    disableCampaign();
}
```

#### Protect the budget

Set a total campaign budget and a maximum discount per user in advance. Deduct each discount from the remaining budget automatically and stop issuing discounts when the budget runs out.

#### Keep a version history and an audit trail

For every configuration change, record who made it, what changed and the values before and after. That makes it possible to reconstruct the sequence of events later.

## Wire validation into the API

The controller delegates each request to the service above.

```java
// src/main/java/com/example/discount/controller/DiscountController.java
package com.example.discount.controller;

import com.example.discount.service.DiscountService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/discount")
public class DiscountController {

    private final DiscountService discountService;

    public DiscountController(DiscountService discountService) {
        this.discountService = discountService;
    }

    @PostMapping("/apply")
    public String applyDiscount(@RequestParam double price,
                                @RequestParam double amount,
                                @RequestParam String type) {
        discountService.applyDiscount(price, amount, type);
        return "Discount applied";
    }
}
```

## One last acceptance check

Hide the name of the promotion. Can the reviewer identify the coupon just by looking at what customers pay on these sample orders? If the answer is unclear, add more test orders before clicking Publish.
