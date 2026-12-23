const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

const WIDGET_INFO_XML = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/spendly_widget_desc"
    android:initialLayout="@layout/spendly_widget"
    android:minWidth="180dp"
    android:minHeight="110dp"
    android:minResizeWidth="140dp"
    android:minResizeHeight="96dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:resizeMode="horizontal|vertical"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`;

const WIDGET_BG_LIGHT_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#E1F8E9" />
    <corners android:radius="22dp" />
    <stroke android:width="1dp" android:color="#CBEFD9" />
</shape>
`;

const WIDGET_BG_DARK_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#10231B" />
    <corners android:radius="22dp" />
    <stroke android:width="1dp" android:color="#1F4A38" />
</shape>
`;

const WIDGET_PILL_LIGHT_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#CBEFD9" />
    <corners android:radius="999dp" />
</shape>
`;

const WIDGET_PILL_DARK_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#1D3D2E" />
    <corners android:radius="999dp" />
</shape>
`;

const WIDGET_CTA_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#059669" />
    <corners android:radius="999dp" />
</shape>
`;

const WIDGET_COLORS_LIGHT_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="spendly_widget_name">Spendivity Quick Log</string>
    <string name="spendly_widget_desc">Open the calculator to record a transaction. Wallet amounts stay private.</string>
    <color name="spendly_widget_ink">#0B291E</color>
    <color name="spendly_widget_subink">#35604E</color>
    <color name="spendly_widget_divider">#1F0B291E</color>
</resources>
`;

const WIDGET_COLORS_DARK_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="spendly_widget_ink">#F2FBF6</color>
    <color name="spendly_widget_subink">#98CBB3</color>
    <color name="spendly_widget_divider">#26FFFFFF</color>
</resources>
`;

const WIDGET_LAYOUT_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/spendly_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/spendly_widget_bg"
    android:orientation="vertical"
    android:paddingLeft="16dp"
    android:paddingRight="16dp"
    android:paddingTop="13dp"
    android:paddingBottom="13dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/widget_wallet_name"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="Spendivity"
            android:textColor="@color/spendly_widget_ink"
            android:textSize="14sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/widget_badge"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/spendly_widget_pill"
            android:ellipsize="end"
            android:maxLines="1"
            android:paddingLeft="9dp"
            android:paddingRight="9dp"
            android:paddingTop="3dp"
            android:paddingBottom="3dp"
            android:text="Private"
            android:textColor="@color/spendly_widget_subink"
            android:textSize="11sp"
            android:textStyle="bold" />
    </LinearLayout>

    <TextView
        android:id="@+id/widget_balance"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="••••"
        android:textColor="@color/spendly_widget_ink"
        android:textSize="26sp"
        android:textStyle="bold" />

    <ImageView
        android:layout_width="match_parent"
        android:layout_height="1dp"
        android:layout_marginTop="8dp"
        android:layout_marginBottom="8dp"
        android:background="@color/spendly_widget_divider"
        android:contentDescription="" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/widget_left_label"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="SPENT TODAY"
                android:textColor="@color/spendly_widget_subink"
                android:textSize="9sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_left_value"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="••••"
                android:textColor="@color/spendly_widget_ink"
                android:textSize="13sp"
                android:textStyle="bold" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/widget_right_label"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="DAILY BUDGET"
                android:textColor="@color/spendly_widget_subink"
                android:textSize="9sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_right_value"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="••••"
                android:textColor="@color/spendly_widget_ink"
                android:textSize="13sp"
                android:textStyle="bold" />
        </LinearLayout>

        <TextView
            android:id="@+id/widget_log_btn"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/spendly_widget_cta"
            android:paddingLeft="12dp"
            android:paddingRight="12dp"
            android:paddingTop="6dp"
            android:paddingBottom="6dp"
            android:text="+ Log"
            android:textColor="#FFFFFF"
            android:textSize="12sp"
            android:textStyle="bold" />
    </LinearLayout>
</LinearLayout>
`;

function widgetProviderKt(pkg, scheme) {
  return `package ${pkg}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

class SpendlyWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    for (id in appWidgetIds) {
      updateSingleWidget(context, appWidgetManager, id)
    }
  }

  companion object {
    const val PREFS_NAME = "spendly_home_widget_v1"

    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, SpendlyWidgetProvider::class.java))
      for (id in ids) {
        updateSingleWidget(context, manager, id)
      }
    }

    private fun updateSingleWidget(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int
    ) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      // Never read a legacy private snapshot from launcher-accessible cached views.
      prefs.edit().clear().apply()
      val walletName = "Spendivity"
      val balanceText = "••••"
      val badgeText = "Private"
      val leftLabel = "SPENT TODAY"
      val leftValue = "••••"
      val rightLabel = "DAILY BUDGET"
      val rightValue = "••••"

      val views = RemoteViews(context.packageName, R.layout.spendly_widget)
      views.setTextViewText(R.id.widget_wallet_name, walletName)
      views.setTextViewText(R.id.widget_balance, balanceText)
      views.setTextViewText(R.id.widget_badge, badgeText)
      views.setTextViewText(R.id.widget_left_label, leftLabel)
      views.setTextViewText(R.id.widget_left_value, leftValue)
      views.setTextViewText(R.id.widget_right_label, rightLabel)
      views.setTextViewText(R.id.widget_right_value, rightValue)

      val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?: Intent(context, MainActivity::class.java)
      launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      val pending = PendingIntent.getActivity(
        context,
        0,
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      // Distinct root route for quick Log. Existing calculator preserves its draft
      // and active wallet. No amount or transaction action travels in this intent.
      val logIntent = Intent(Intent.ACTION_VIEW, Uri.parse("${scheme}:///?quickLog=1"), context, MainActivity::class.java)
      logIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      val logPending = PendingIntent.getActivity(
        context,
        1,
        logIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.spendly_widget_root, pending)
      views.setOnClickPendingIntent(R.id.widget_log_btn, logPending)

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }
  }
}
`;
}

function widgetModuleKt(pkg) {
  return `package ${pkg}

import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class SpendlyWidgetModule(
  private val reactCtx: ReactApplicationContext
) : ReactContextBaseJavaModule(reactCtx) {

  override fun getName(): String = "SpendlyWidget"

  @ReactMethod
  fun updateWidget(
    walletName: String,
    balanceText: String,
    badgeText: String,
    leftLabel: String,
    leftValue: String,
    rightLabel: String,
    rightValue: String
  ) {
    val prefs = reactCtx.getSharedPreferences(SpendlyWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
    // Keep the bridge signature compatible with existing JS, but discard all values.
    prefs.edit().clear().apply()
    SpendlyWidgetProvider.refreshAll(reactCtx)
  }
}
`;
}

function widgetPackageKt(pkg) {
  return `package ${pkg}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class SpendlyWidgetPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(SpendlyWidgetModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

function writeFileEnsureDir(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

module.exports = function withSpendlyWidget(config) {
  const pkg = config.android?.package || 'com.shoaib.spendly';
  const configuredScheme = Array.isArray(config.scheme) ? config.scheme[0] : config.scheme;
  const scheme = typeof configuredScheme === 'string' && /^[a-zA-Z][a-zA-Z0-9+.-]*$/.test(configuredScheme)
    ? configuredScheme : 'spendly';

  // 1. Register AppWidgetProvider receiver in AndroidManifest.xml
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) return cfg;
    app.receiver = app.receiver || [];
    const exists = app.receiver.some(
      (r) => r.$?.['android:name'] === '.SpendlyWidgetProvider'
    );
    if (!exists) {
      app.receiver.push({
        $: {
          'android:name': '.SpendlyWidgetProvider',
          'android:exported': 'true',
          'android:label': '@string/spendly_widget_name',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.appwidget.action.APPWIDGET_UPDATE',
                },
              },
            ],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/spendly_widget_info',
            },
          },
        ],
      });
    }
    return cfg;
  });

  // 2. Register SpendlyWidgetPackage in MainApplication.kt
  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('SpendlyWidgetPackage')) {
      contents = contents.replace(
        'PackageList(this).packages.apply {',
        'PackageList(this).packages.apply {\n          add(SpendlyWidgetPackage())'
      );
      cfg.modResults.contents = contents;
    }
    return cfg;
  });

  // 3. Emit Android resources + Kotlin Provider/Module/Package
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const root = cfg.modRequest.platformProjectRoot;
      const resDir = path.join(root, 'app', 'src', 'main', 'res');
      const javaDir = path.join(root, 'app', 'src', 'main', 'java', ...pkg.split('.'));

      writeFileEnsureDir(path.join(resDir, 'xml', 'spendly_widget_info.xml'), WIDGET_INFO_XML);
      writeFileEnsureDir(path.join(resDir, 'layout', 'spendly_widget.xml'), WIDGET_LAYOUT_XML);
      writeFileEnsureDir(path.join(resDir, 'drawable', 'spendly_widget_bg.xml'), WIDGET_BG_LIGHT_XML);
      writeFileEnsureDir(path.join(resDir, 'drawable-night', 'spendly_widget_bg.xml'), WIDGET_BG_DARK_XML);
      writeFileEnsureDir(path.join(resDir, 'drawable', 'spendly_widget_pill.xml'), WIDGET_PILL_LIGHT_XML);
      writeFileEnsureDir(path.join(resDir, 'drawable-night', 'spendly_widget_pill.xml'), WIDGET_PILL_DARK_XML);
      writeFileEnsureDir(path.join(resDir, 'drawable', 'spendly_widget_cta.xml'), WIDGET_CTA_XML);
      writeFileEnsureDir(path.join(resDir, 'values', 'spendly_widget.xml'), WIDGET_COLORS_LIGHT_XML);
      writeFileEnsureDir(path.join(resDir, 'values-night', 'spendly_widget.xml'), WIDGET_COLORS_DARK_XML);

      writeFileEnsureDir(path.join(javaDir, 'SpendlyWidgetProvider.kt'), widgetProviderKt(pkg, scheme));
      writeFileEnsureDir(path.join(javaDir, 'SpendlyWidgetModule.kt'), widgetModuleKt(pkg));
      writeFileEnsureDir(path.join(javaDir, 'SpendlyWidgetPackage.kt'), widgetPackageKt(pkg));

      return cfg;
    },
  ]);

  return config;
};
