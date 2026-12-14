package com.tou.android.di

import com.tou.android.data.repository.AuthRepository
import com.tou.android.data.repository.AuthRepositoryImpl
import com.tou.android.data.repository.CardRepository
import com.tou.android.data.repository.CardRepositoryImpl
import com.tou.android.data.repository.MediaRepository
import com.tou.android.data.repository.MediaRepositoryImpl
import com.tou.android.data.repository.OrderRepository
import com.tou.android.data.repository.OrderRepositoryImpl
import com.tou.android.data.repository.ProfileRepository
import com.tou.android.data.repository.ProfileRepositoryImpl
import com.tou.android.data.repository.PublicCardRepository
import com.tou.android.data.repository.PublicCardRepositoryImpl
import com.tou.android.data.repository.TemplateRepository
import com.tou.android.data.repository.TemplateRepositoryImpl
import com.tou.android.data.repository.UserRepository
import com.tou.android.data.repository.UserRepositoryImpl
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
abstract class RepositoryModule {

    @Binds
    @Singleton
    abstract fun bindAuthRepository(impl: AuthRepositoryImpl): AuthRepository

    @Binds
    @Singleton
    abstract fun bindUserRepository(impl: UserRepositoryImpl): UserRepository

    @Binds
    @Singleton
    abstract fun bindProfileRepository(impl: ProfileRepositoryImpl): ProfileRepository

    @Binds
    @Singleton
    abstract fun bindPublicCardRepository(impl: PublicCardRepositoryImpl): PublicCardRepository

    @Binds
    @Singleton
    abstract fun bindCardRepository(impl: CardRepositoryImpl): CardRepository

    @Binds
    @Singleton
    abstract fun bindOrderRepository(impl: OrderRepositoryImpl): OrderRepository

    @Binds
    @Singleton
    abstract fun bindTemplateRepository(impl: TemplateRepositoryImpl): TemplateRepository

    @Binds
    @Singleton
    abstract fun bindMediaRepository(impl: MediaRepositoryImpl): MediaRepository
}
