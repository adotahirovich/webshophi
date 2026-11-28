export const localProducts = [
  {
    id: "local-oriental",
    name: "Oriental",
    category: "Home scent",
    price: 39.90,
    stock: 12,
    images: ["/images/WhatsApp_Image_2026-11-28_at_15.13.18.jpeg"],
    description: "Melon, ananas, jagoda, geranijum, breskva, tonka i kokos u svježem Hareem Istanbul potpisu."
  },
  {
    id: "local-saffron",
    name: "Saffron",
    category: "Home scent",
    price: 39.90,
    stock: 8,
    images: ["/images/WhatsApp_Image_2026-11-28_at_15.13.18_(1).jpeg"],
    description: "Karamela, šafran, amber, vanilija i đumbir za topao i upečatljiv prostor."
  },
  {
    id: "local-blackcurrant",
    name: "Blackcurrant",
    category: "Home scent",
    price: 39.90,
    stock: 10,
    images: ["/images/WhatsApp_Image_2026-11-28_at_15.13.18_(2).jpeg"],
    description: "Narandža, crna ribizla, bijelo cvijeće, šljiva, kedar i mošus."
  },
  {
    id: "local-clove",
    name: "Clove",
    category: "Home scent",
    price: 39.90,
    stock: 7,
    images: ["/images/WhatsApp_Image_2026-11-28_at_15.13.18_(3).jpeg"],
    description: "Limun, tonka, kedar, mošus, klinčić i amber u karakterističnoj kompoziciji."
  },
  {
    id: "local-marrakech",
    name: "Marrakech",
    category: "Premium home perfume",
    price: 49.90,
    stock: 6,
    images: ["/images/WhatsApp_Image_2026-11-28_at_15.13.18_(4).jpeg"],
    description: "Lotos, sandalovina i magnolija u premium Hareem Istanbul mirisu za dom."
  },
  ...[1, 2, 3, 4, 5, 6].map((number, index) => ({
    id: `local-parfem-${number}`,
    name: `Hareem Istanbul ${String(number).padStart(2, "0")}`,
    category: "Fragrance",
    price: 59.90 + index * 5,
    stock: 5,
    images: [`/images/parfem${number}.jpg`],
    description: "Originalni Hareem Istanbul miris za svakodnevni ritual i poseban trenutak."
  }))
];
