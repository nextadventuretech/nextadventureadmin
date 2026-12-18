const trackingFormConfig = (() => {
  const personalFields = [
  ["phone", "Số điện thoại", "tel", true, "tel"],
  ["name", "Họ và tên", "text", true, "name"],
  ["dob", "Ngày sinh", "date", true, "bday"],
  ["gender", "Giới tính", "text", true],
  ["identity", "CCCD / Hộ chiếu", "text", true],
  ["email", "Email", "email", true, "email"],
];

  const emergencyFields = [
  ["emergency", "Họ tên người liên hệ khẩn cấp", "text", true],
  ["emergencyPhone", "Số điện thoại người liên hệ khẩn cấp", "tel", true],
];
  const tripFields = [
    ["pickup", "Điểm đón", "text"], ["dropoff", "Điểm trả", "text"],
  ];
  const tripInformationFields = [...tripFields, ["medal", "Tên in trên huy chương", "text", true]];
  const healthFields = [
    ["height", "Chiều cao (cm)", "number", true], ["weight", "Cân nặng (kg)", "number", true],
    ["healthHistory", "Bạn có tiền sử bệnh lý nào sau đây không?", "text", true],
    ["diet", "Yêu cầu về chế độ ăn uống", "text", true],
    ["health", "Thông tin sức khỏe bổ sung/bệnh nền (nếu có)", "textarea"],
    ["experience", "Kinh nghiệm leo núi của bạn (Nếu có)", "textarea"],
  ];
  const manifestFields = [...personalFields, ...emergencyFields, ...tripInformationFields, ...healthFields]
    .filter(([key]) => key !== "identity");
  const healthOptions = ["Tim mạch, huyết áp cao", "Hen suyễn, bệnh phổi mãn tính", "Động kinh hoặc co giật",
    "Sợ độ cao (acrophobia)", "Đang dùng thuốc điều trị dài hạn", "Đang mang thai",
    "Dị ứng côn trùng, phấn hoa", "Không có vấn đề sức khỏe đặc biệt"];
  const dietOptions = ["Ăn chay", "Không ăn hành", "Không có yêu cầu nào đặc biệt"];
  const sheetOptions = {
    healthHistory: { format: "dropdown", options: healthOptions, multiple: true },
    diet: { format: "other", options: dietOptions, multiple: true },
  };
  const configurable = tripFields.filter(([key]) => key === "pickup" || key === "dropoff");
  const multiValueFields = [...configurable.map(([key]) => key), "healthHistory", "diet"];
  const formats = { text: "Text", dropdown: "Dropdown", other: "Dropdown + Khác" };
  const maxOptions = 30;
  const maxOptionLength = 120;
  const maxMultiLength = (maxOptions + 1) * (maxOptionLength + 1) - 1;
  const noOpenSlotMessage = "Hiện đã đủ thông tin. Liên hệ Admin nếu bạn cần hỗ trợ thêm thông tin.";
  const isRecord = (value) => value && typeof value === "object" && !Array.isArray(value);

  function validOptions(values) {
    return Array.isArray(values) && values.length > 0 && values.length <= maxOptions &&
      values.every((value) => typeof value === "string" && value.length <= maxOptionLength && value.trim() === value && value.length > 0 && !/[\r\n]/.test(value)) &&
      new Set(values).size === values.length;
  }

  function dropdownConfig(value) {
    if (validOptions(value)) return { format: "dropdown", options: value };
    if (!isRecord(value) || (value.visible !== undefined && typeof value.visible !== "boolean")) return null;
    const visibility = value.visible === false ? { visible: false } : {};
    if (value.format === "text") return { format: "text", ...visibility };
    if (["dropdown", "other"].includes(value.format) && validOptions(value.options)
      && (value.multiple === undefined || typeof value.multiple === "boolean")) {
      return { format: value.format, options: value.options, ...visibility };
    }
    return null;
  }

  function routeSettings(settings, route) {
    return Object.hasOwn(settings ?? {}, route) ? settings[route] : null;
  }

  function optionsForRoute(settings, route) {
    const fields = routeSettings(settings, route);
    if (!isRecord(fields)) return {};
    return Object.fromEntries(configurable.flatMap(([key]) => {
      const config = Object.hasOwn(fields, key) ? dropdownConfig(fields[key]) : null;
      return config ? [[key, config]] : [];
    }));
  }

  function validCatalogEntry(value) {
    if (!isRecord(value)) return false;
    const keys = Object.keys(value);
    return keys.length > 0 && keys.every((key) => key === "position"
      ? Number.isSafeInteger(value.position) && value.position >= 0
      : key === "visible" && typeof value.visible === "boolean");
  }

  function routeCatalog(routes, settings) {
    return [...new Set(Array.isArray(routes) ? routes : [])]
      .filter((name) => typeof name === "string" && name.trim())
      .map((name) => {
        const catalog = routeSettings(settings, name)?.catalog;
        const configured = validCatalogEntry(catalog);
        return {
          name,
          position: configured ? catalog.position ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER,
          visible: !configured || catalog.visible !== false,
        };
      })
      .sort((first, second) => first.position - second.position);
  }

  function mergeScopedSettings(current, proposed, canEditFields, canEditCatalog) {
    if (canEditFields && canEditCatalog) return proposed;
    const fields = canEditFields ? proposed : current;
    const catalogs = canEditCatalog ? proposed : current;
    return Object.fromEntries([...new Set([...Object.keys(fields), ...Object.keys(catalogs)])].flatMap((route) => {
      const settings = { ...routeSettings(fields, route) };
      const catalog = routeSettings(catalogs, route)?.catalog;
      if (catalog) settings.catalog = catalog;
      else delete settings.catalog;
      return Object.keys(settings).length ? [[route, settings]] : [];
    }));
  }

  function validSettings(settings) {
    return Boolean(isRecord(settings) && Object.entries(settings).every(([route, fields]) =>
      route.trim() && route.length <= 120 && isRecord(fields) &&
      (!Object.hasOwn(fields, "visible") || typeof fields.visible === "boolean") &&
      (!Object.hasOwn(fields, "catalog") || validCatalogEntry(fields.catalog)) &&
      Object.keys(fields).filter((key) => key !== "visible" && key !== "catalog").length === Object.keys(optionsForRoute(settings, route)).length));
  }

  function isUnder16(birth, departure) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || !/^\d{4}-\d{2}-\d{2}$/.test(departure)) return false;
    return Number(departure.slice(0, 4)) - Number(birth.slice(0, 4)) -
      Number(departure.slice(5) < birth.slice(5)) < 16;
  }

  return { personalFields, emergencyFields, tripInformationFields, healthFields, manifestFields, sheetOptions, configurable, multiValueFields, formats, maxOptions, maxOptionLength, maxMultiLength, noOpenSlotMessage, optionsForRoute, routeCatalog, mergeScopedSettings, validSettings, isUnder16 };
})();

if (typeof module === "object") module.exports = trackingFormConfig;
