package io.github.bigyws.bikespeedo;

import android.service.notification.NotificationListenerService;

/**
 * 알림 내용은 읽지 않습니다. 안드로이드가 "지금 재생 중인 곡"을 알려 주는 조건이
 * 알림 접근 허용이라서, 그 허용을 받기 위한 빈 서비스입니다.
 */
public class NotifListener extends NotificationListenerService { }
