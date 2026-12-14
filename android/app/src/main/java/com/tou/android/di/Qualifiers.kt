package com.tou.android.di

import javax.inject.Qualifier

@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class SnakeCaseJson

@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class CamelCaseJson
