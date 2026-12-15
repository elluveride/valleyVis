package org.jetbrains.annotations;
import java.lang.annotation.*;
@Retention(RetentionPolicy.CLASS)
public @interface Contract { String value() default ""; boolean pure() default false; String mutates() default ""; }
