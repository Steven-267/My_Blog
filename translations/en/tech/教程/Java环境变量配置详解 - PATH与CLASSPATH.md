---
slug: "java-path-and-classpath"
title: "Configuring PATH and CLASSPATH for Java"
description: "Learn how the shell finds Java tools, how the JVM finds classes and why Maven or Gradle makes dependency management easier."
---

When you type `java` in a terminal, your shell has to find an executable. Once that executable starts, Java has to find the classes your program uses. `PATH` and `CLASSPATH` describe different parts of that process.

## PATH

The `PATH` environment variable lists directories that the operating system and shell search for executables. With the JDK's `bin` directory on that list, you can run commands such as `javac`, `java` and `jar` from any working directory.

### Why configure PATH?

1. Make Java tools available throughout your shell environment.
2. Run each command without typing its full installation path.
3. Keep command-line development convenient as you move between projects.

### Common JDK commands

- `java` launches the JVM and runs a program.
- `javac` compiles Java source files.
- `jar` creates and manages JAR archives.
- `javap` disassembles class files.
- `jdb` starts the Java debugger.

## CLASSPATH

If you've used Maven for a Java web project, you've already encountered the problem that a class path solves.

The Java compiler and runtime need to locate class files. A class path typically contains directories and JAR files. Your own compiled classes and external libraries must be accessible to the tools that use them.

Setting the `CLASSPATH` environment variable by hand is a traditional way to supply that information. Modern projects usually let **Apache Maven** or Gradle resolve dependencies and construct the class paths for each build task.

## How Maven manages the class path

### 1. Maven as a build tool

- **Build automation.** Maven provides a standard project layout and a lifecycle for building, testing, packaging and publishing Java projects.
- **Dependency management.** Declare libraries in `pom.xml`. Maven downloads and manages them from Maven Central or other configured repositories.
- **Version selection.** Specify dependency versions and let Maven resolve the dependency graph. You still need to check that the selected versions work together.
- **Plugins.** Add plugins for specialized build and deployment tasks.
- **Lifecycle phases.** Compilation, testing, packaging and deployment follow a defined sequence.

### 2. Manually configuring CLASSPATH

- **Manual upkeep.** You list the required JARs and class directories yourself and update that list as dependencies change.
- **Dependency resolution.** You must also find, download and add each library's dependencies. Conflicting versions can be difficult to spot.
- **Build tasks.** A class path only tells Java where to look for classes. You still need commands or tools for compilation, testing, packaging and deployment.

For most projects, a build tool saves maintenance work by keeping dependency versions and build steps in the project.

## Do I need to set CLASSPATH at all?

Consider a simple Java program run without Maven. What can it find by default?

### What Java can see

1. **Current directory.** In a typical class-path invocation with no class path specified, Java uses the current directory. You can run a class from here if its package layout matches.
2. **Standard library.** Core packages such as `java.lang`, `java.util` and `java.io` are provided by the Java platform. You don't add their locations to your application class path.
3. **Other platform APIs.** Features such as RMI and Java 2D come from the corresponding platform modules in modern JDKs. The older JDK extension mechanism worked differently.
4. **Your own classes.** Compiled classes are available when the current directory or another class-path entry contains the correct package hierarchy.

### A recommendation for modern projects

The default is convenient for a small experiment. Maven and Gradle give a team more control over the dependencies used for compilation, testing and execution. That matters as a project grows.

## How PATH and CLASSPATH differ

Both settings describe collections of paths. You can add and remove entries, and it's usually worth removing duplicates. Treat them as ordered lists because search order can determine which executable or class wins.

| Question | PATH | CLASSPATH |
| --- | --- | --- |
| What does it contain? | Directories containing executable programs | Directories of classes and JAR files |
| Who uses it? | The operating system and shell | Java tools and class loaders |
| How is it set? | System or shell environment | Environment, command-line options or a project build tool |

In practice, `PATH` helps start Java, while the class path helps Java load application code.

## Configuration examples

### Add Java to PATH

On Windows, use a Command Prompt command such as the following.

```bat
set "PATH=%PATH%;C:\Program Files\Java\jdk-11\bin"
```

For a Linux or macOS shell, substitute your actual JDK installation directory. This example uses a Linux path.

```bash
export PATH="$PATH:/usr/lib/jvm/java-11-openjdk/bin"
```

### Configure a class path manually

These examples show the platform-specific path separators. For shared projects, I prefer a build tool.

```bash
# Windows
set CLASSPATH=.;C:\myproject\lib\*;C:\myproject\classes

# Linux/macOS
export CLASSPATH=.:~/myproject/lib/*:~/myproject/classes
```

### Declare the dependency in Maven

```xml
<dependencies>
    <dependency>
        <groupId>org.apache.commons</groupId>
        <artifactId>commons-lang3</artifactId>
        <version>3.12.0</version>
    </dependency>
</dependencies>
```

## Development checklist

1. **Verify PATH.** Check the installation directory, run `java -version` and `javac -version`, and look for duplicate or conflicting entries.
2. **Manage dependencies per project.** Prefer Maven or Gradle to a global `CLASSPATH`. This keeps projects with different library versions independent.
3. **Keep the development environment predictable.** Most IDEs can import a build configuration and set up the class path automatically. Follow a standard project layout so the build tool and IDE agree.

## Takeaway

Configure `PATH` so your Java tools are available from the command line. Let the project build manage its own class path. Knowing which layer is responsible helps you distinguish a missing command from a missing class and makes the setup easier for teammates to reproduce.
