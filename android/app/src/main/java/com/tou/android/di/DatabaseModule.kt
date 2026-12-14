package com.tou.android.di

import android.content.Context
import androidx.room.Room
import com.tou.android.data.local.db.TouDatabase
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): TouDatabase {
        return Room.databaseBuilder(
            context,
            TouDatabase::class.java,
            "tou.db"
        ).build()
    }

    @Provides
    fun provideUserDao(db: TouDatabase) = db.userDao()

    @Provides
    fun provideProfileDao(db: TouDatabase) = db.profileDao()
}
