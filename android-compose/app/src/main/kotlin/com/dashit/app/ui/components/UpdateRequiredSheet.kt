package com.dashit.app.ui.components

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashit.app.BuildConfig
import com.dashit.app.core.design.DashitColors
import com.dashit.app.data.ShopRules

/**
 * Full-screen non-dismissable update gate for Android.
 * Matches iOS `UpdateRequiredView` in `AppVersion.swift`: shown whenever
 * `config/store.minAndroidVersion` / `minAndroidVersionCode` is newer than the
 * installed app version.
 */
@Composable
fun UpdateRequiredSheet(rules: ShopRules) {
    val context = LocalContext.current
    val title = rules.updateTitle.ifBlank { "Update DASHit to keep ordering" }
    val message = rules.updateMessage.ifBlank {
        "A new version is on Google Play. This one is too old to place orders. Updating takes a minute, and your account, addresses and orders stay as they are."
    }

    // Consume back presses so the sheet cannot be dismissed.
    BackHandler(enabled = true) { }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.55f))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null
            ) { },
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(
                    color = DashitColors.SurfaceRaised,
                    shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)
                )
                .padding(horizontal = 22.dp, vertical = 26.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(
                imageVector = Icons.Rounded.SystemUpdate,
                contentDescription = null,
                tint = Color(0xFFFF5B00),
                modifier = Modifier.size(34.dp)
            )
            Text(
                text = title,
                color = DashitColors.TextPrimary,
                fontSize = 22.sp,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = message,
                color = DashitColors.TextSecondary,
                fontSize = 15.sp,
                lineHeight = 21.sp
            )
            Spacer(modifier = Modifier.height(4.dp))
            Button(
                onClick = {
                    val pkg = context.packageName
                    val marketIntent = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$pkg"))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    val webIntent = Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("https://play.google.com/store/apps/details?id=$pkg")
                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    try {
                        context.startActivity(marketIntent)
                    } catch (_: ActivityNotFoundException) {
                        context.startActivity(webIntent)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFF5B00)),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(54.dp)
            ) {
                Text(
                    text = "Update on Google Play",
                    color = Color.White,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold
                )
            }
            Text(
                text = "You have version ${BuildConfig.VERSION_NAME}.",
                color = DashitColors.TextMuted,
                fontSize = 13.sp,
                modifier = Modifier.align(Alignment.CenterHorizontally)
            )
        }
    }
}
