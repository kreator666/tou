package com.tou.android.navigation

sealed class TouScreen(val route: String) {
    data object Login : TouScreen("login")
    data object Register : TouScreen("register")
    data object Home : TouScreen("home")
    data object ProfileEdit : TouScreen("profile_edit")
    data object PublicCard : TouScreen("public_card")
}
