package com.tou.android.ui.home

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.tou.android.R
import com.tou.android.ui.card.CardScreen
import com.tou.android.ui.me.MeScreen
import com.tou.android.ui.order.OrderScreen
import com.tou.android.ui.profile.ProfileScreen
import com.tou.android.ui.workshop.WorkshopScreen

sealed class TopLevelRoute(val route: String, val labelRes: Int, val icon: ImageVector) {
    data object Profile : TopLevelRoute("profile_tab", R.string.tab_profile, Icons.Default.Person)
    data object Card : TopLevelRoute("card_tab", R.string.tab_card, Icons.Default.Menu)
    data object Workshop : TopLevelRoute("workshop_tab", R.string.tab_workshop, Icons.Default.Build)
    data object Me : TopLevelRoute("me_tab", R.string.tab_me, Icons.Default.Settings)
}

private val topLevelRoutes = listOf(
    TopLevelRoute.Profile,
    TopLevelRoute.Card,
    TopLevelRoute.Workshop,
    TopLevelRoute.Me
)

@Composable
fun HomeScreen(
    onLogout: () -> Unit,
    onEditProfile: () -> Unit
) {
    val navController = rememberNavController()

    Scaffold(
        bottomBar = {
            NavigationBar {
                val navBackStackEntry by navController.currentBackStackEntryAsState()
                val currentDestination = navBackStackEntry?.destination
                topLevelRoutes.forEach { route ->
                    NavigationBarItem(
                        icon = { Icon(route.icon, contentDescription = null) },
                        label = { Text(stringResource(route.labelRes)) },
                        selected = currentDestination?.hierarchy?.any { it.route == route.route } == true,
                        onClick = {
                            navController.navigate(route.route) {
                                popUpTo(navController.graph.findStartDestination().id) {
                                    saveState = true
                                }
                                launchSingleTop = true
                                restoreState = true
                            }
                        }
                    )
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = TopLevelRoute.Profile.route,
            modifier = Modifier.padding(innerPadding)
        ) {
            composable(TopLevelRoute.Profile.route) { ProfileScreen(onEditProfile = onEditProfile) }
            composable(TopLevelRoute.Card.route) { CardScreen() }
            composable(TopLevelRoute.Workshop.route) { WorkshopScreen() }
            composable(TopLevelRoute.Me.route) {
                MeScreen(onLogout = onLogout)
            }
        }
    }
}
