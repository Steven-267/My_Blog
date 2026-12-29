---
slug: "cnn-introduction-for-java-developers"
title: "How a convolutional neural network sees an image"
description: "Use Java loops and a small matrix to understand filters, feature maps, ReLU, pooling and image classification without heavy math."
---

Many Java developers working on AI applications use image classification, optical character recognition (OCR), object detection or multimodal recognition without ever training a model from scratch.

Then the documentation starts talking about CNNs, convolutional layers, feature extraction and pooling. It can feel a lot like meeting Spring beans for the first time. The individual words seem familiar, but how do the pieces fit together?

Let's use a few arrays and loops to see **how a CNN reads an image**.

## The basic idea

CNN stands for convolutional neural network. In an image classifier, a CNN slides small windows across a picture and builds up a hierarchy of features, from edges and textures to shapes and eventually whole objects.

Imagine feeding it a picture of a cat. A simplified account of what successive layers learn might go like this.

- There's an edge here.
- This region has a distinct texture.
- That shape resembles an ear.
- This one looks like an eye.
- Taken together, these features suggest a cat.

## Start with an array

A Java programmer can think of a grayscale image as a two-dimensional array.

```text
image[h][w]
```

For a color image with three channels, we can add another dimension.

```text
image[h][w][3]
```

The picture is a collection of numbers. Each layer of a CNN processes those numbers to extract useful features.

## What is convolution?

Take a small matrix, slide it across the image and perform a calculation on each patch it covers.

The matrix is called a **kernel** or **filter**. Think of it as a feature detector. One filter might respond strongly to horizontal edges, another to vertical edges and a third to changes in texture.

Here's what that calculation looks like in Java.

```java
for (int i = 0; i < imageHeight - 2; i++) {
    for (int j = 0; j < imageWidth - 2; j++) {
        double sum = 0;
        for (int ki = 0; ki < 3; ki++) {
            for (int kj = 0; kj < 3; kj++) {
                sum += image[i + ki][j + kj] * kernel[ki][kj];
            }
        }
        output[i][j] = sum;
    }
}
```

At each position we do four things.

1. Take a `3 x 3` patch of the image.
2. Multiply each value by the corresponding value in a `3 x 3` kernel.
3. Add the products.
4. Store the sum as a new value.

Slide the filter across the whole image and the resulting array is a **feature map**.

## What does a kernel learn?

When we write validation, routing or risk management code, a developer usually supplies the rules. A CNN learns the numbers in its kernels during training.

For a simple supervised classification task, we give the network many pictures labeled as cats or dogs. Training repeatedly adjusts the kernel parameters. Over time, the filters become sensitive to local features that help distinguish the classes.

That ability to learn useful visual features from examples is the key idea.

## A minimal CNN

Here's a common teaching example.

```text
Image → Convolution → Activation → Pooling → Convolution → Activation → Pooling → Fully connected layer → Prediction
```

Let's take each piece in turn.

## 1. Convolutional layers extract local features

A convolutional layer looks for edges, corners, textures and small shapes.

Early layers tend to capture simple patterns. Later layers combine those patterns into more abstract ones. You might picture the progression as lines, then textures, then parts of an animal's face and eventually evidence for the animal as a whole.

## 2. Activation functions let the network represent complex patterns

A common activation function is `ReLU`. Its rule is simple.

```text
If the value is below zero, replace it with zero.
Otherwise, keep the value.
```

Why add this step? Stacking linear transformations alone still gives a linear transformation. A nonlinear activation lets the network represent a much wider range of patterns.

## 3. Pooling keeps strong responses and reduces computation

A common operation is **max pooling**. In a small region such as a `2 x 2` square, it keeps only the largest value.

This reduces the amount of data later layers have to process. It also preserves strong responses and can make small local shifts less important. You can think of it as compressing a feature map while keeping its most prominent signals.

## 4. A fully connected layer makes the final decision

After several rounds of processing, the model has collected a range of features. In this example, a fully connected layer combines them for classification. After converting its scores to probabilities, a prediction might look like this.

- Cat — `0.92`
- Dog — `0.07`
- Something else — `0.01`

The classifier chooses the most likely category.

## Why CNNs work well with images

### 1. A dense network can require a huge number of parameters

An image contains many pixels. Connecting every pixel to every neuron in the next layer makes the number of weights grow quickly.

A CNN uses local connections and shared parameters. It looks at one small patch at a time and reuses the same filter across the image. That greatly reduces the number of parameters.

### 2. Neighboring pixels carry meaning

Images have spatial structure. Think about the position of a nose relative to the eyes, or a mouth just below the nose. A CNN is well suited to finding this kind of local relationship.

## A Java developer's mental model

- The image is the input data.
- Kernels act as filters whose rules are learned from examples.
- Stacked convolutions form a series of feature extraction steps.
- Pooling compresses those features.
- The classification layer uses the features to make a decision.

The whole network resembles an image-processing pipeline whose filtering rules are learned during training.

## Why application developers should know this

> I build AI applications. How much of the underlying vision model do I really need to understand?

You can get a lot of value from the basics. Sooner or later, you'll run into questions like these.

- How does an image classifier differ from an OCR model?
- Why are some models a better fit for edge devices?
- Why does resolution matter so much for certain tasks?
- What is a feature extraction backbone?
- Why are some older models fast at inference but less accurate?

Even if you never train a model, knowing how a CNN works makes vision documentation easier to read.

## Where CNNs fit alongside today's larger models

Many modern vision and multimodal models use Transformers or variants of them. A CNN remains an excellent place to start learning computer vision.

- Its core operation is easy to picture.
- Lightweight vision tasks still use CNNs and convolutional feature extractors.
- An understanding of convolution makes it easier to approach ResNet, object detection, image segmentation and the Vision Transformer (ViT).

## Three things to remember

1. CNNs are a family of neural networks particularly well suited to images.
2. Sliding kernels extract features layer by layer, from edges to evidence for whole objects.
3. Training teaches the network which visual patterns matter.

## What this gives us in practice

For Java and AI application developers, the payoff is being able to understand a vision model, see why an image task was designed a certain way and discuss more than the API contract with a machine learning engineer. It also helps when evaluating OCR, visual inspection, recognition and multimodal features.

A CNN learns to extract useful information from pictures and uses that information to make predictions. That's enough of a foundation to keep exploring.
