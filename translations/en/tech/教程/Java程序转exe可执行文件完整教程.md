---
slug: "windows-installer-java-jre"
title: "Packaging a Java app and its JRE in a Windows installer"
description: "A step-by-step walkthrough of creating an EXE launcher with exe4j and bundling it with a Java runtime in Inno Setup."
---

I wrote a Java desktop tool on macOS and wanted people to be able to run it as soon as they installed it. I used exe4j to create a launcher for the JAR, then switched to Windows and bundled the launcher and Java Runtime Environment (JRE) with Inno Setup.

## Configure a launcher for the JAR

Download the software from the [exe4j website](https://www.ej-technologies.com/exe4j) and follow the licensing instructions for your version.

### Step 1. Open exe4j

![The exe4j welcome screen](/My_Blog/assets/images/tutorials/java-exe/step1.png)

### Step 2. Choose the project type

![Selecting JAR in EXE mode](/My_Blog/assets/images/tutorials/java-exe/step2.png)

### Step 3. Enter the application details

![Basic application settings](/My_Blog/assets/images/tutorials/java-exe/step3.png)

### Step 4. Configure the executable

![Setting the EXE filename and icon](/My_Blog/assets/images/tutorials/java-exe/step4.png)

For this build, select the 64-bit architecture.

![Selecting the 64-bit architecture](/My_Blog/assets/images/tutorials/java-exe/step5.png)

### Step 5. Configure the Java invocation

![Setting the path to the JAR file](/My_Blog/assets/images/tutorials/java-exe/step6.png)

### Step 6. Specify the JRE requirements

![Choosing the minimum supported JRE version](/My_Blog/assets/images/tutorials/java-exe/step7.png)

### Step 7. Configure the splash screen

![Optional splash screen settings](/My_Blog/assets/images/tutorials/java-exe/step8.png)

### Step 8. Build the executable

![Starting the EXE build](/My_Blog/assets/images/tutorials/java-exe/step9.png)

### Step 9. Finish generating the EXE

![The completed EXE build](/My_Blog/assets/images/tutorials/java-exe/step10.png)

## Bundle the JRE with Inno Setup

The EXE still needs a Java runtime on the target machine. Including a JRE in the installer lets the application run on a computer where the user has never installed Java.

### Step 10. Prepare the runtime files

![The JRE directory ready for packaging](/My_Blog/assets/images/tutorials/java-exe/step11.png)

### Step 11. Create an Inno Setup project

Launch Inno Setup and start a new installer project.

![The Inno Setup project wizard](/My_Blog/assets/images/tutorials/java-exe/step12.png)

### Step 12. Enter the application information

![Application information in Inno Setup](/My_Blog/assets/images/tutorials/java-exe/step13.png)

### Step 13. Add the files and directories

![Adding the executable and the JRE directory](/My_Blog/assets/images/tutorials/java-exe/step14.png)

**Include both the EXE you just built and the complete JRE directory.**

### Step 14. Choose installation options

![Installation wizard options](/My_Blog/assets/images/tutorials/java-exe/step15.png)

### Step 15. Compile the installer

![Building the final installer](/My_Blog/assets/images/tutorials/java-exe/step16.png)

### Step 16. Finish packaging

![The installer build has completed](/My_Blog/assets/images/tutorials/java-exe/step17.png)

## The result

The installer now contains everything needed to run the Java application on a compatible Windows machine. Users can install it without setting up a JRE first.

### Example file layout

![The final file structure](/My_Blog/assets/images/tutorials/java-exe/step18.png)

### Running the installer

![The Windows installation wizard in action](/My_Blog/assets/images/tutorials/java-exe/step19.png)

## Packaging checklist

1. Verify that the Java application runs and prepare its JAR.
2. Use exe4j to build an EXE launcher for the JAR.
3. Download and prepare the selected JRE version.
4. Package the EXE and JRE together in Inno Setup.
5. Test installation and launch on the target environment.

### What to double-check

- **Architecture.** Match the 32-bit or 64-bit runtime to the launcher and target system.
- **Version.** The JRE must meet the minimum version required by the application.
- **Completeness.** Missing runtime files can prevent startup. Include the entire JRE directory.
- **Paths.** Configure the relative paths between the launcher and the JRE correctly in the installer.

### Why I like this approach

A bundled runtime removes an installation step for the user and gives me control over the Java version. A standard Windows installer is familiar, and I can customize the application icon and splash screen. The end result is a Java desktop tool that people can install and launch much like any other Windows application.
