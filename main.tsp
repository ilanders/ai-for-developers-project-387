import "@typespec/http";

using Http;

@service(#{ title: "Календарь звонков API" })
namespace CallCalendar;

@format("uuid")
scalar UUID extends string;

@format("email")
scalar GuestEmail extends string;

@minValue(15)
@maxValue(180)
scalar DurationMinutes extends int32;

@example(#{
  id: "550e8400-e29b-41d4-a716-446655440000",
  name: "Консультация",
  description: "Обсуждение задачи",
  durationMinutes: 45
})
model MeetingType {
  @doc("Уникальный системный идентификатор Типа встречи.")
  id: UUID;

  @doc("Название после удаления внешних пробелов: от 1 до 100 символов. Уникально без учёта регистра.")
  name: string;

  @doc("Необязательное описание. Внешние пробелы удаляются; максимум 1000 символов. Пустое описание считается отсутствующим.")
  description?: string;

  @doc("Целое количество минут от 15 до 180 включительно, кратное 15.")
  durationMinutes: DurationMinutes;
}

model CreateMeetingTypeRequest {
  @doc("Название Типа встречи. После удаления внешних пробелов — от 1 до 100 символов; названия уникальны без учёта регистра.")
  name: string;

  @doc("Необязательное описание. После удаления внешних пробелов — не более 1000 символов. Пустое значение считается отсутствующим; null не принимается.")
  description?: string;

  @doc("Длительность в целых минутах: от 15 до 180 включительно, с шагом 15.")
  durationMinutes: DurationMinutes;
}

model CreateMeetingTypeSuccess {
  @statusCode statusCode: 201;
  @body body: MeetingType;
}

model ValidationErrorDetail {
  @doc("Имя поля, в котором обнаружена ошибка.")
  field: string;

  @doc("Пояснение на русском языке.")
  message: string;
}

model ValidationError {
  code: "VALIDATION_ERROR";
  message: string;
  details: ValidationErrorDetail[];
}

model NotFoundError {
  code: "NOT_FOUND";
  message: string;
}

model SlotUnavailableError {
  code: "SLOT_UNAVAILABLE";
  message: string;
}

model ValidationErrorResponse {
  @statusCode statusCode: 422;
  @body body: ValidationError;
}

model NotFoundErrorResponse {
  @statusCode statusCode: 404;
  @body body: NotFoundError;
}

model SlotUnavailableErrorResponse {
  @statusCode statusCode: 409;
  @body body: SlotUnavailableError;
}

model Availability {
  @doc("Системный идентификатор Типа встречи.")
  meetingTypeId: UUID;

  @doc("Отсортированные по возрастанию старты в часовом поясе Europe/Moscow. Каждый момент передаётся со смещением +03:00.")
  availableStarts: offsetDateTime[];
}

model AvailabilitySuccess {
  @statusCode statusCode: 200;
  @body body: Availability;
}

model CreateBookingRequest {
  @doc("Системный идентификатор выбранного Типа встречи.")
  meetingTypeId: UUID;

  @doc("Начало Записи в формате RFC 3339 со смещением +03:00.")
  startsAt: offsetDateTime;

  @doc("Имя Гостя. После удаления внешних пробелов — от 1 до 100 символов.")
  guestName: string;

  @doc("Email Гостя. Внешние пробелы удаляются; проверяется синтаксис и длина до 254 символов. Регистр сохраняется.")
  guestEmail: GuestEmail;
}

model Booking {
  @doc("Системный идентификатор Записи.")
  id: UUID;

  @doc("Системный идентификатор Типа встречи.")
  meetingTypeId: UUID;

  @doc("Название Типа встречи на момент ответа.")
  meetingTypeName: string;

  @doc("Длительность Типа встречи в целых минутах.")
  durationMinutes: DurationMinutes;

  @doc("Начало Записи в формате RFC 3339 со смещением +03:00.")
  startsAt: offsetDateTime;

  @doc("Конец Записи в формате RFC 3339 со смещением +03:00.")
  endsAt: offsetDateTime;

  @doc("Имя Гостя.")
  guestName: string;

  @doc("Email Гостя.")
  guestEmail: GuestEmail;
}

model CreateBookingSuccess {
  @statusCode statusCode: 201;
  @body body: Booking;
}

@route("/api/admin/meeting-types")
interface AdminMeetingTypes {
  @doc("Создаёт Тип встречи. Названия уникальны без учёта регистра; типы нельзя изменять или удалять. Аутентификация не требуется.")
  @opExample(#{
    parameters: #{
      request: #{
        name: "Консультация",
        description: "Обсуждение задачи",
        durationMinutes: 45
      }
    },
    returnType: #{
      statusCode: 201,
      body: #{
        id: "550e8400-e29b-41d4-a716-446655440000",
        name: "Консультация",
        description: "Обсуждение задачи",
        durationMinutes: 45
      }
    }
  })
  @opExample(#{
    parameters: #{
      request: #{
        name: "Консультация",
        durationMinutes: 45
      }
    },
    returnType: #{
      statusCode: 422,
      body: #{
        code: "VALIDATION_ERROR",
        message: "Проверьте введённые данные",
        details: #[#{
          field: "name",
          message: "Тип встречи с таким названием уже существует"
        }]
      }
    }
  })
  @post
  op create(@body request: CreateMeetingTypeRequest):
    CreateMeetingTypeSuccess | ValidationErrorResponse;
}

@route("/api/public/meeting-types")
interface PublicMeetingTypes {
  @doc("Возвращает Типы встречи в порядке создания. Если типов нет, возвращает пустой массив. Аутентификация не требуется.")
  @opExample(#{
    returnType: #[#{
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "Консультация",
      description: "Обсуждение задачи",
      durationMinutes: 45
    }]
  })
  @get
  op list(): MeetingType[];

  @doc("Возвращает старты выбранного Типа встречи в текущем Окне записи. Окно — 14 календарных дат по Europe/Moscow, включая сегодня и дату через 13 дней; рабочее время — понедельник–пятница, 09:00–18:00. Старты идут с шагом длительности Типа встречи от 09:00; прошедшие старты исключены. Запись может заканчиваться ровно в 18:00. Пустой результат — availableStarts: []. Аутентификация не требуется.")
  @opExample(#{
    parameters: #{
      meetingTypeId: "550e8400-e29b-41d4-a716-446655440000"
    },
    returnType: #{
      statusCode: 200,
      body: #{
        meetingTypeId: "550e8400-e29b-41d4-a716-446655440000",
        availableStarts: #[
          offsetDateTime.fromISO("2026-12-07T09:00:00+03:00"),
          offsetDateTime.fromISO("2026-12-07T09:45:00+03:00")
        ]
      }
    }
  })
  @opExample(#{
    parameters: #{
      meetingTypeId: "550e8400-e29b-41d4-a716-446655440000"
    },
    returnType: #{
      statusCode: 404,
      body: #{
        code: "NOT_FOUND",
        message: "Тип встречи не найден"
      }
    }
  })
  @get
  @route("/{meetingTypeId}/availability")
  op getAvailability(@path meetingTypeId: UUID):
    AvailabilitySuccess | ValidationErrorResponse | NotFoundErrorResponse;
}

@route("/api/public/bookings")
interface PublicBookings {
  @doc("Создаёт Запись, если Доступное время всё ещё свободно. Пересечения запрещены для всех Типов встречи; среди одновременных запросов на пересекающееся время успешно выполняется не более одного. Соседние интервалы допустимы. Если старт прошёл или занят, возвращает 409 SLOT_UNAVAILABLE без автоматического выбора другого времени и без раскрытия данных другой Записи. Аутентификация не требуется.")
  @opExample(#{
    parameters: #{
      request: #{
        meetingTypeId: "550e8400-e29b-41d4-a716-446655440000",
        startsAt: offsetDateTime.fromISO("2026-12-07T09:00:00+03:00"),
        guestName: "Анна",
        guestEmail: "anna@example.com"
      }
    },
    returnType: #{
      statusCode: 201,
      body: #{
        id: "650e8400-e29b-41d4-a716-446655440000",
        meetingTypeId: "550e8400-e29b-41d4-a716-446655440000",
        meetingTypeName: "Консультация",
        durationMinutes: 45,
        startsAt: offsetDateTime.fromISO("2026-12-07T09:00:00+03:00"),
        endsAt: offsetDateTime.fromISO("2026-12-07T09:45:00+03:00"),
        guestName: "Анна",
        guestEmail: "anna@example.com"
      }
    }
  })
  @opExample(#{
    parameters: #{
      request: #{
        meetingTypeId: "550e8400-e29b-41d4-a716-446655440000",
        startsAt: offsetDateTime.fromISO("2026-12-07T09:00:00+03:00"),
        guestName: "",
        guestEmail: "not-an-email"
      }
    },
    returnType: #{
      statusCode: 422,
      body: #{
        code: "VALIDATION_ERROR",
        message: "Проверьте введённые данные",
        details: #[#{
          field: "guestEmail",
          message: "Укажите корректный email"
        }]
      }
    }
  })
  @opExample(#{
    parameters: #{
      request: #{
        meetingTypeId: "550e8400-e29b-41d4-a716-446655440000",
        startsAt: offsetDateTime.fromISO("2026-12-07T09:00:00+03:00"),
        guestName: "Анна",
        guestEmail: "anna@example.com"
      }
    },
    returnType: #{
      statusCode: 404,
      body: #{
        code: "NOT_FOUND",
        message: "Тип встречи не найден"
      }
    }
  })
  @opExample(#{
    parameters: #{
      request: #{
        meetingTypeId: "550e8400-e29b-41d4-a716-446655440000",
        startsAt: offsetDateTime.fromISO("2026-12-07T09:00:00+03:00"),
        guestName: "Анна",
        guestEmail: "anna@example.com"
      }
    },
    returnType: #{
      statusCode: 409,
      body: #{
        code: "SLOT_UNAVAILABLE",
        message: "Выбранное время больше недоступно. Обновите список доступного времени и выберите другой вариант"
      }
    }
  })
  @post
  op create(@body request: CreateBookingRequest):
    CreateBookingSuccess
      | ValidationErrorResponse
      | NotFoundErrorResponse
      | SlotUnavailableErrorResponse;
}

@route("/api/admin/bookings")
interface AdminBookings {
  @doc("Возвращает все Записи всех Типов встречи, начинающиеся строго позже текущего момента. Список не ограничен Окном записи, отсортирован по startsAt по возрастанию; если Записей нет, возвращает []. Аутентификация не требуется.")
  @opExample(#{
    returnType: #[#{
      id: "650e8400-e29b-41d4-a716-446655440000",
      meetingTypeId: "550e8400-e29b-41d4-a716-446655440000",
      meetingTypeName: "Консультация",
      durationMinutes: 45,
      startsAt: offsetDateTime.fromISO("2026-12-07T09:00:00+03:00"),
      endsAt: offsetDateTime.fromISO("2026-12-07T09:45:00+03:00"),
      guestName: "Анна",
      guestEmail: "anna@example.com"
    }]
  })
  @get
  op list(): Booking[];
}
