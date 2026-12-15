package com.acmerobotics.dashboard.config;
import java.lang.annotation.*;
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE)
public @interface Config { String value() default ""; }
