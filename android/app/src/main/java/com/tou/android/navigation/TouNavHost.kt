package com.tou.android.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.tou.android.data.local.datastore.TokenDataStore
import com.tou.android.nfc.NfcEventBus
import com.tou.android.ui.auth.LoginScreen
import com.tou.android.ui.auth.RegisterScreen
import com.tou.android.ui.card.PublicCardScreen
import com.tou.android.ui.home.HomeScreen
import com.tou.android.ui.profile.ProfileEditScreen
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

@Composable
fun TouNavHost() {
    val navController = rememberNavController()
    val viewModel: NavHostViewModel = hiltViewModel()
    val isLoggedIn by viewModel.isLoggedIn.collectAsStateWithLifecycle(initialValue = false)
    val checked by viewModel.checked.collectAsStateWithLifecycle()

    LaunchedEffect(checked, isLoggedIn) {
        if (checked) {
            if (isLoggedIn) {
                navController.navigate(TouScreen.Home.route) {
                    popUpTo(0) { inclusive = true }
                }
            } else {
                navController.navigate(TouScreen.Login.route) {
                    popUpTo(0) { inclusive = true }
                }
            }
        }
    }

    LaunchedEffect(Unit) {
        viewModel.nfcEvents.collect { event ->
            when (event) {
                is com.tou.android.nfc.NfcEvent.CardScanned -> {
                    navController.navigate("${TouScreen.PublicCard.route}/${event.token}") {
                        launchSingleTop = true
                    }
                }
            }
        }
    }

    NavHost(
        navController = navController,
        startDestination = "splash"
    ) {
        composable("splash") { }
        composable(TouScreen.Login.route) {
            LoginScreen(
                onLoginSuccess = {
                    navController.navigate(TouScreen.Home.route) {
                        popUpTo(0) { inclusive = true }
                    }
                },
                onNavigateToRegister = {
                    navController.navigate(TouScreen.Register.route)
                }
            )
        }
        composable(TouScreen.Register.route) {
            RegisterScreen(
                onRegisterSuccess = {
                    navController.navigate(TouScreen.Home.route) {
                        popUpTo(0) { inclusive = true }
                    }
                },
                onBack = { navController.popBackStack() }
            )
        }
        composable(TouScreen.Home.route) {
            HomeScreen(
                onLogout = {
                    navController.navigate(TouScreen.Login.route) {
                        popUpTo(0) { inclusive = true }
                    }
                },
                onEditProfile = {
                    navController.navigate(TouScreen.ProfileEdit.route)
                }
            )
        }
        composable(TouScreen.ProfileEdit.route) {
            ProfileEditScreen(
                onBack = { navController.popBackStack() },
                onSaved = { navController.popBackStack() }
            )
        }
        composable(
            route = "${TouScreen.PublicCard.route}/{token}",
            arguments = listOf(navArgument("token") { type = NavType.StringType })
        ) {
            PublicCardScreen(
                onBack = { navController.popBackStack() }
            )
        }
    }
}

@HiltViewModel
class NavHostViewModel @Inject constructor(
    tokenDataStore: TokenDataStore,
    private val nfcEventBus: NfcEventBus
) : ViewModel() {

    val isLoggedIn: StateFlow<Boolean> = tokenDataStore.isLoggedIn
        .stateIn(viewModelScope, SharingStarted.Eagerly, false)
    private val _checked = MutableStateFlow(false)
    val checked: StateFlow<Boolean> = _checked

    val nfcEvents: Flow<com.tou.android.nfc.NfcEvent> = nfcEventBus.events

    init {
        viewModelScope.launch {
            tokenDataStore.isLoggedIn.collect {
                _checked.value = true
            }
        }
    }
}
