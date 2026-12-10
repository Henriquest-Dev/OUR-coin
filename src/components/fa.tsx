/*
 * App icons from Font Awesome (free set). Each export keeps the name the screens already use, so
 * the icons are swapped in one place. Sized like the text around them: the class (size-5…) sets
 * the box and the glyph is centred in it.
 */
import type { CSSProperties, SVGProps } from "react";
import type { IconDefinition } from "@fortawesome/fontawesome-common-types";
import * as s from "@fortawesome/free-solid-svg-icons";
import * as r from "@fortawesome/free-regular-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & { strokeWidth?: number | string; className?: string; style?: CSSProperties };
export type LucideIcon = (p: IconProps) => React.JSX.Element;

function make(def: IconDefinition): LucideIcon {
  const [w, h, , , path] = def.icon;
  // square box with a little air around the glyph
  const side = Math.max(w, h) / 0.84;
  const x = (w - side) / 2;
  const y = (h - side) / 2;
  const paths = Array.isArray(path) ? path : [path];
  const Icon = ({ strokeWidth: _sw, className, style, ...rest }: IconProps) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${x} ${y} ${side} ${side}`} width={24} height={24} fill="currentColor" className={className} style={style} aria-hidden={rest["aria-label"] ? undefined : true} focusable="false" {...rest}>
      {paths.map((d, i) => (
        <path key={i} d={d} opacity={paths.length > 1 && i === 0 ? 0.4 : undefined} />
      ))}
    </svg>
  );
  return Icon;
}

export const AlertCircle = make(s.faCircleExclamation);
export const AlertTriangle = make(s.faTriangleExclamation);
export const ArrowDownLeft = make(s.faArrowDown);
export const ArrowLeft = make(s.faArrowLeft);
export const ArrowLeftRight = make(s.faArrowRightArrowLeft);
export const ArrowRight = make(s.faArrowRight);
export const ArrowUp = make(s.faArrowUp);
export const ArrowUpRight = make(s.faArrowUp);
export const Baby = make(s.faBaby);
export const Banknote = make(s.faMoneyBill);
export const BarChart3 = make(s.faChartColumn);
export const Beer = make(s.faBeerMugEmpty);
export const Bell = make(r.faBell);
export const BellRing = make(s.faBell);
export const BookOpen = make(s.faBookOpen);
export const Briefcase = make(s.faBriefcase);
export const Building2 = make(s.faBuilding);
export const Bus = make(s.faBus);
export const CalendarClock = make(r.faCalendarDays);
export const Car = make(s.faCar);
export const Check = make(s.faCheck);
export const CheckCircle2 = make(s.faCircleCheck);
export const ChevronDown = make(s.faChevronDown);
export const ChevronLeft = make(s.faChevronLeft);
export const ChevronRight = make(s.faChevronRight);
export const Church = make(s.faChurch);
export const Coffee = make(s.faMugHot);
export const Coins = make(s.faCoins);
export const Contact = make(s.faAddressBook);
export const Copy = make(r.faCopy);
export const CreditCard = make(s.faCreditCard);
export const Download = make(s.faDownload);
export const Droplets = make(s.faDroplet);
export const Dumbbell = make(s.faDumbbell);
export const Eye = make(r.faEye);
export const EyeOff = make(r.faEyeSlash);
export const FileDown = make(s.faFileArrowDown);
export const FileText = make(r.faFileLines);
export const Flame = make(s.faFire);
export const Fuel = make(s.faGasPump);
export const Gamepad2 = make(s.faGamepad);
export const Gift = make(s.faGift);
export const GraduationCap = make(s.faGraduationCap);
export const Hand = make(s.faHandHoldingDollar);
export const HandCoins = make(s.faHandHoldingDollar);
export const Handshake = make(r.faHandshake);
export const Heart = make(s.faHeart);
export const HeartPulse = make(s.faHeartPulse);
export const History = make(s.faClockRotateLeft);
export const Home = make(s.faHouse);
export const House = make(s.faHouse);
export const KeyRound = make(s.faKey);
export const Keyboard = make(r.faKeyboard);
export const Landmark = make(s.faBuildingColumns);
export const Laptop = make(s.faLaptop);
export const LayoutDashboard = make(s.faGauge);
export const Leaf = make(s.faLeaf);
export const Lock = make(s.faLock);
export const LogOut = make(s.faRightFromBracket);
export const Mail = make(r.faEnvelope);
export const Menu = make(s.faBars);
export const MessageCircle = make(faWhatsapp);
export const MessageSquareText = make(r.faCommentDots);
export const Mic = make(s.faMicrophone);
export const MicOff = make(s.faMicrophoneSlash);
export const Minus = make(s.faMinus);
export const MoreHorizontal = make(s.faEllipsis);
export const Music = make(s.faMusic);
export const Package = make(s.faBox);
export const PartyPopper = make(s.faChampagneGlasses);
export const PawPrint = make(s.faPaw);
export const Pencil = make(s.faPen);
export const Phone = make(s.faPhone);
export const PhoneOff = make(s.faPhoneSlash);
export const PiggyBank = make(s.faPiggyBank);
export const Pill = make(s.faPills);
export const Plane = make(s.faPlane);
export const Plus = make(s.faPlus);
export const Receipt = make(s.faReceipt);
export const Repeat = make(s.faRepeat);
export const RotateCcw = make(s.faRotateLeft);
export const Scissors = make(s.faScissors);
export const Search = make(s.faMagnifyingGlass);
export const Send = make(s.faPaperPlane);
export const Settings = make(s.faGear);
export const Share = make(s.faShareNodes);
export const Shield = make(s.faShieldHalved);
export const Shirt = make(s.faShirt);
export const ShoppingCart = make(s.faCartShopping);
export const SkipForward = make(s.faForward);
export const Smartphone = make(s.faMobileScreen);
export const Sparkles = make(s.faStar);
export const Sprout = make(s.faSeedling);
export const Square = make(s.faSquare);
export const SquarePlus = make(r.faSquarePlus);
export const Store = make(s.faStore);
export const Sun = make(r.faSun);
export const Tags = make(s.faTags);
export const Ticket = make(s.faTicket);
export const Trash2 = make(r.faTrashCan);
export const TrendingDown = make(s.faArrowTrendDown);
export const TrendingUp = make(s.faArrowTrendUp);
export const Truck = make(s.faTruck);
export const Tv = make(s.faTv);
export const Undo2 = make(s.faRotateLeft);
export const Upload = make(s.faUpload);
export const User = make(r.faUser);
export const UserPlus = make(s.faUserPlus);
export const Users = make(s.faUsers);
export const UsersRound = make(s.faUserGroup);
export const UtensilsCrossed = make(s.faUtensils);
export const Wallet = make(s.faWallet);
export const Wifi = make(s.faWifi);
export const WifiOff = make(s.faPlugCircleXmark);
export const Wrench = make(s.faWrench);
export const X = make(s.faXmark);
export const Delete = make(s.faDeleteLeft);
export const XCircle = make(s.faCircleXmark);
export const Zap = make(s.faBolt);
