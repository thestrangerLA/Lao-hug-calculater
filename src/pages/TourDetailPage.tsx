import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, ArrowRight, Save, Trash2, MapPin, BedDouble, Truck, Plane, TrainFront, PlusCircle, Camera, UtensilsCrossed, Users, FileText, Clock, Eye, EyeOff, Printer, Earth, Bike, Calculator, User, Globe, Calendar, Info, PieChart, TrendingUp } from "lucide-react";
import { TotalCostCard } from '@/components/tour/TotalCostCard';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ExchangeRateCard } from '@/components/tour/ExchangeRateCard';
import { doc, setDoc, serverTimestamp, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { 
    Currency, 
    TourInfo, 
    TourCosts, 
    SavedCalculation, 
    ExchangeRates, 
    Accommodation, 
    Room, 
    Trip, 
    Flight, 
    TrainTicket, 
    EntranceFee, 
    MealCost, 
    GuideFee, 
    DocumentFee, 
    OverseasPackage, 
    Activity 
} from '@/types';

const currencySymbols: Record<Currency, string> = {
    USD: '$ (ดอลลาร์)',
    THB: '฿ (บาท)',
    LAK: '₭ (กีบ)',
    CNY: '¥ (หยวน)',
};

const formatNumber = (num: number) => new Intl.NumberFormat('en-US').format(num);

const initialRates: ExchangeRates = {
    USD: { THB: 38, LAK: 25000, CNY: 8, USD: 1 },
    THB: { USD: 0.032, LAK: 700, CNY: 0.25, THB: 1 },
    CNY: { USD: 0.20, THB: 6, LAK: 3500, CNY: 1 },
    LAK: { USD: 0.00005, THB: 0.0015, CNY: 0.00035, LAK: 1 },
};

const CostCategoryContent = ({ title, icon, children, summary }: { title: string, icon: React.ReactNode, children: React.ReactNode, summary: React.ReactNode }) => (
     <AccordionItem value={title.toLowerCase().replace(/\s/g, '-')} className="bg-white px-6 sm:px-8 py-2 rounded-2xl border border-slate-200 shadow-sm mb-5 overflow-hidden transition-all hover:shadow-md">
        <AccordionTrigger className="text-lg font-bold py-4 hover:no-underline group">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-slate-900 text-white shadow-sm">
                {icon}
            </div>
            <span className="tracking-tight text-slate-900 font-bold text-base sm:text-lg">{title}</span>
          </div>
        </AccordionTrigger>
        <AccordionContent className="pt-2 pb-6">
            <div className="space-y-6">
                {children}
                <div className="pt-4 border-t border-slate-200">
                    {summary}
                </div>
            </div>
        </AccordionContent>
    </AccordionItem>
);

export default function TourDetailPage() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { id: calculationId } = useParams<{ id: string }>();
    
    const [tourInfo, setTourInfo] = useState<TourInfo>({
        mouContact: '', groupCode: '', destinationCountry: '', program: '',
        numDays: 1, numNights: 0, numPeople: 1, travelerInfo: ''
    });

    const [allCosts, setAllCosts] = useState<TourCosts>({
        accommodations: [], trips: [], flights: [], trainTickets: [],
        entranceFees: [], meals: [], guides: [], documents: [], overseasPackages: [], activities: []
    });

    const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(initialRates);
    const [profitPercentage, setProfitPercentage] = useState<number>(20);
    const [itemVisibility, setItemVisibility] = useState<Record<string, boolean>>({});
    const [activeTab, setActiveTab] = useState('info');
    const [loading, setLoading] = useState(true);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    useEffect(() => {
        if (!calculationId) return;

        const docRef = doc(db, 'tourCalculations', calculationId);
        const unsubscribe = onSnapshot(docRef, (snapshot) => {
            if (snapshot.exists()) {
                const data = snapshot.data() as SavedCalculation;
                
                setTourInfo(data.tourInfo || {
                    mouContact: '', groupCode: '', destinationCountry: '', program: '',
                    numDays: data.days || 1, numNights: 0, numPeople: 1, travelerInfo: ''
                });
                setAllCosts({
                    accommodations: [], trips: [], flights: [], trainTickets: [],
                    entranceFees: [], meals: [], guides: [], documents: [], overseasPackages: [], activities: [],
                    ...(data.costs || data.allCosts || {})
                });
                if (data.exchangeRates) setExchangeRates(data.exchangeRates);
                if (data.markupPercentage !== undefined) setProfitPercentage(data.markupPercentage);
                setLoading(false);
            } else {
                toast.error("Calculation not found.");
                navigate('/tour/cost-calculator');
            }
        }, (error) => {
            handleFirestoreError(error, OperationType.GET, `tourCalculations/${calculationId}`);
        });

        return () => unsubscribe();
    }, [calculationId, navigate, user]);

    const updateCosts = useCallback((category: keyof TourCosts, data: any[]) => {
        setAllCosts(prev => ({ ...prev, [category]: data }));
    }, []);

    const handleSaveCalculation = async () => {
        if (!calculationId) return;
        
        const docRef = doc(db, 'tourCalculations', calculationId);
        const dataToSave = {
            uid: user?.uid || 'guest',
            name: tourInfo.program || 'Unnamed Tour',
            days: tourInfo.numDays,
            markupPercentage: profitPercentage,
            markupAmount: 0, // Could be calculated
            tourInfo: JSON.parse(JSON.stringify(tourInfo)),
            costs: JSON.parse(JSON.stringify(allCosts)),
            exchangeRates: JSON.parse(JSON.stringify(exchangeRates)),
            createdAt: serverTimestamp(),
        };

        try {
            await setDoc(docRef, dataToSave, { merge: true });
            toast.success("บันทึกการคำนวณสำเร็จ");
        } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `tourCalculations/${calculationId}`);
        }
    };
    
    const handleDeleteCalculation = async () => {
        if (!calculationId) return;
        try {
            const docRef = doc(db, 'tourCalculations', calculationId);
            await deleteDoc(docRef);
            toast.success("ลบข้อมูลสำเร็จ");
            navigate('/tour/cost-calculator');
        } catch (error: any) {
            toast.error("ลบข้อมูลล้มเหลว: " + (error.message || "Unknown error"));
            handleFirestoreError(error, OperationType.DELETE, `tourCalculations/${calculationId}`);
        }
    };

    const toggleItemVisibility = (itemId: string) => {
        setItemVisibility(prev => ({ ...prev, [itemId]: !prev[itemId] }));
    };

    const addItem = <T extends keyof TourCosts>(category: T, newItem: any) => {
        const currentItems = allCosts[category] as any[] || [];
        updateCosts(category, [...currentItems, newItem]);
    };

    const updateItem = <T extends keyof TourCosts>(category: T, itemId: string, field: string, value: any) => {
        const currentItems = allCosts[category] as any[];
        const updatedItems = currentItems.map(item => item.id === itemId ? { ...item, [field]: value } : item);
        updateCosts(category, updatedItems as TourCosts[T]);
    };
    
    const deleteItem = <T extends keyof TourCosts>(category: T, itemId: string) => {
        const updatedItems = (allCosts[category] || []).filter((item: any) => item.id !== itemId);
        updateCosts(category, updatedItems as TourCosts[T]);
    };

    // Specific Adders
    const addAccommodation = () => addItem('accommodations', { id: uuidv4(), name: '', type: 'hotel', checkInDate: '', rooms: [{ id: uuidv4(), date: '', type: 'เตียงเดี่ยว', numRooms: 1, numNights: 1, price: 0, currency: 'USD' }] });
    const updateRoom = (accId: string, roomId: string, field: string, value: any) => {
        const updatedAccs = allCosts.accommodations.map(a => {
            if (a.id === accId) {
                return { ...a, rooms: a.rooms.map(r => r.id === roomId ? { ...r, [field]: value } : r) };
            }
            return a;
        });
        updateCosts('accommodations', updatedAccs);
    };

    const addRoom = (accId: string) => {
        const acc = allCosts.accommodations.find(a => a.id === accId);
        const accommodations = allCosts.accommodations.map(a => {
            if (a.id === accId) {
                const newRoom = { id: uuidv4(), date: a.checkInDate, type: 'เตียงเดี่ยว', numRooms: 1, numNights: 1, price: 0, currency: 'USD' };
                return { ...a, rooms: [...a.rooms, newRoom] };
            }
            return a;
        });
        updateCosts('accommodations', accommodations);
    };
    const deleteRoom = (accId: string, roomId: string) => {
         const accommodations = allCosts.accommodations.map(acc => {
            if (acc.id === accId) {
                return { ...acc, rooms: acc.rooms.filter(room => room.id !== roomId) };
            }
            return acc;
        });
        updateCosts('accommodations', accommodations);
    };

    const addTrip = () => addItem('trips', { id: uuidv4(), date: '', location: '', route: '', vehicleType: 'รถตู้ธรรมดา', numVehicles: 1, numDays: 1, pricePerVehicle: 0, currency: 'USD' });
    const addFlight = () => addItem('flights', { id: uuidv4(), from: '', to: '', departureDate: '', departureTime: '08:00', pricePerPerson: 0, numPeople: 1, currency: 'USD' });
    const addTrainTicket = () => addItem('trainTickets', { id: uuidv4(), from: '', to: '', departureDate: '', departureTime: '08:00', ticketClass: '', numTickets: 1, pricePerTicket: 0, pricePerPerson: 0, numPeople: 1, currency: 'LAK' });
    const addEntranceFee = () => addItem('entranceFees', { id: uuidv4(), date: '', locationName: '', pax: 1, numLocations: 1, price: 0, currency: 'LAK' });
    const addMealCost = () => addItem('meals', { id: uuidv4(), date: '', name: '', pax: 1, breakfast: 0, lunch: 0, dinner: 0, pricePerMeal: 0, currency: 'LAK' });
    const addGuideFee = () => addItem('guides', { id: uuidv4(), date: '', guideName: '', numGuides: 1, numDays: 1, pricePerDay: 0, currency: 'LAK' });
    const addDocumentFee = () => addItem('documents', { id: uuidv4(), date: '', documentName: '', pax: 1, price: 0, currency: 'LAK' });
    const addOverseasPackage = () => addItem('overseasPackages', { id: uuidv4(), date: '', name: '', price: 0, currency: 'USD' });
    const addActivity = () => addItem('activities', { id: uuidv4(), date: '', name: '', pax: 1, price: 0, currency: 'LAK' });

    // --- Totals ---
    const getTrainTicketItemTotal = (ticket: any) => {
        const price = ticket.pricePerPerson ?? ticket.pricePerTicket ?? 0;
        const qty = ticket.numPeople ?? ticket.numTickets ?? 0;
        return price * qty;
    };

    const getAccommodationItemTotal = (acc: Accommodation) => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        acc.rooms.forEach(room => {
            totals[room.currency] += (room.numRooms || 0) * (room.numNights || 0) * (room.price || 0);
        });
        return totals;
    };

    const accommodationTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.accommodations?.forEach(acc => {
            acc.rooms.forEach(room => {
                totals[room.currency] += (room.numRooms || 0) * (room.numNights || 0) * (room.price || 0);
            });
        });
        return totals;
    }, [allCosts.accommodations]);

    const tripTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.trips?.forEach(trip => {
            totals[trip.currency] += (trip.numVehicles || 0) * (trip.numDays || 0) * (trip.pricePerVehicle || 0);
        });
        return totals;
    }, [allCosts.trips]);

    const flightTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.flights?.forEach(flight => {
            totals[flight.currency] += (flight.pricePerPerson || 0) * (flight.numPeople || 0);
        });
        return totals;
    }, [allCosts.flights]);
    
    const trainTicketTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.trainTickets?.forEach(ticket => {
            totals[ticket.currency] += getTrainTicketItemTotal(ticket);
        });
        return totals;
    }, [allCosts.trainTickets]);

    const entranceFeeTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.entranceFees?.forEach(fee => {
            totals[fee.currency] += (fee.pax || 0) * (fee.numLocations || 0) * (fee.price || 0);
        });
        return totals;
    }, [allCosts.entranceFees]);

    const mealTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.meals?.forEach(meal => {
            totals[meal.currency] += ((meal.breakfast || 0) + (meal.lunch || 0) + (meal.dinner || 0)) * (meal.pricePerMeal || 0) * (meal.pax || 0);
        });
        return totals;
    }, [allCosts.meals]);

    const guideTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.guides?.forEach(guide => {
            totals[guide.currency] += (guide.numGuides || 0) * (guide.numDays || 0) * (guide.pricePerDay || 0);
        });
        return totals;
    }, [allCosts.guides]);

    const documentTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.documents?.forEach(doc => {
            totals[doc.currency] += (doc.pax || 0) * (doc.price || 0);
        });
        return totals;
    }, [allCosts.documents]);

    const overseasPackageTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.overseasPackages?.forEach(pkg => {
            totals[pkg.currency] += pkg.price || 0;
        });
        return totals;
    }, [allCosts.overseasPackages]);
    
    const activityTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        allCosts.activities?.forEach(activity => {
            totals[activity.currency] += (activity.pax || 0) * (activity.price || 0);
        });
        return totals;
    }, [allCosts.activities]);

    const totalsByCategory = {
        'ค่าที่พัก': accommodationTotals,
        'ค่าขนส่ง': tripTotals,
        'ค่าตั๋วเครื่องบิน': flightTotals,
        'ค่าตั๋วรถไฟ': trainTicketTotals,
        'ค่าเข้าชมสถานที่': entranceFeeTotals,
        'ค่าอาหาร': mealTotals,
        'ค่าไกด์': guideTotals,
        'ค่าเอกสาร': documentTotals,
        'ค่าแพ็กเกจต่างประเทศ': overseasPackageTotals,
        'ค่ากิจกรรม': activityTotals,
    };

    const grandTotals = useMemo(() => {
        const totals: Record<Currency, number> = { USD: 0, THB: 0, LAK: 0, CNY: 0 };
        Object.values(totalsByCategory).forEach(categoryTotals => {
            (Object.keys(totals) as Currency[]).forEach(currency => {
                totals[currency] += categoryTotals[currency];
            });
        });
        return totals;
    }, [totalsByCategory]);

    const CategorySummary = ({ totals }: { totals: Record<Currency, number> }) => {
        const filteredTotals = Object.entries(totals).filter(([, value]) => value > 0);
        if (filteredTotals.length === 0) return null;

        return (
            <div className="mt-4 rounded-2xl bg-indigo-50/70 p-4 border border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">สรุปยอดหมวดนี้:</span>
                <div className="flex flex-wrap items-center gap-3">
                    {filteredTotals.map(([currency, value]) => (
                        <div key={currency} className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-indigo-200 shadow-2xs">
                            <span className="text-xs font-bold text-indigo-700">{currency}:</span>
                            <span className="text-base font-extrabold text-indigo-950">{formatNumber(value)}</span>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    if (loading) {
        return <div className="flex items-center justify-center h-screen">Loading...</div>;
    }

    return (
        <div className="flex min-h-screen w-full flex-col bg-slate-50/50">
            <header className="sticky top-0 z-50 flex h-20 items-center gap-4 border-b border-slate-200/80 bg-white/90 px-6 backdrop-blur-xl sm:px-10 print:hidden shadow-sm">
                <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full hover:bg-slate-100 transition-all active:scale-95 text-slate-700" asChild>
                    <Link to="/tour/cost-calculator">
                        <ArrowLeft className="h-5 w-5" />
                        <span className="sr-only">กลับไปยังหน้ารายการ</span>
                    </Link>
                </Button>
                <div className="flex-1">
                    <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-3 text-slate-900">
                        <div className="p-2.5 bg-gradient-to-tr from-slate-900 to-indigo-950 text-white rounded-2xl shadow-md">
                            <Calculator className="h-5 w-5"/>
                        </div>
                        ระบบคำนวณค่าใช้จ่ายทัวร์
                    </h1>
                </div>
                 <div className="flex items-center gap-2 sm:gap-3">
                    <Button variant="outline" size="default" className="flex rounded-xl px-3 sm:px-5 font-bold border-slate-200 hover:bg-slate-100 transition-all text-slate-700 h-11" onClick={() => window.print()}>
                        <Printer className="sm:mr-2 h-4 w-4" />
                        <span className="hidden sm:inline">พิมพ์</span>
                    </Button>
                    <Button variant="ghost" size="default" className="flex rounded-xl px-3 sm:px-4 font-bold text-red-600 hover:bg-red-50 transition-all h-11" onClick={() => setIsDeleteDialogOpen(true)}>
                        <Trash2 className="sm:mr-2 h-4 w-4" />
                        <span className="hidden sm:inline">ลบ</span>
                    </Button>
                    <Button size="default" onClick={handleSaveCalculation} className="rounded-xl px-5 sm:px-7 font-bold shadow-lg shadow-indigo-500/10 hover:shadow-indigo-500/20 transition-all active:scale-95 bg-slate-900 hover:bg-indigo-950 text-white h-11">
                        <Save className="sm:mr-2 h-4 w-4" />
                        <span className="hidden sm:inline">บันทึกข้อมูล</span>
                        <span className="inline sm:hidden text-xs">Save</span>
                    </Button>
                </div>
            </header>

            <main className="flex w-full flex-1 flex-col gap-8 p-4 sm:p-8 md:p-10 bg-slate-50/50 print:p-0 print:bg-white">
                <div className="w-full max-w-6xl mx-auto">
                    <div className="w-full print:hidden">
                        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                            <TabsList className="grid w-full grid-cols-2 md:grid-cols-5 h-auto p-1.5 bg-slate-900/95 text-slate-300 rounded-2xl shadow-xl mb-8 border border-slate-800 gap-1.5">
                                <TabsTrigger value="info" className="rounded-xl py-3 px-3 font-bold text-xs sm:text-sm gap-2 text-slate-300 hover:text-white data-[selected]:bg-white data-[selected]:text-slate-900 data-[selected]:shadow-lg data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-lg transition-all">
                                    <MapPin className="h-4 w-4 shrink-0 text-indigo-400 data-[selected]:text-slate-900" />
                                    <span className="truncate">1. ข้อมูลพื้นฐาน</span>
                                </TabsTrigger>
                                <TabsTrigger value="costs" className="rounded-xl py-3 px-3 font-bold text-xs sm:text-sm gap-2 text-slate-300 hover:text-white data-[selected]:bg-white data-[selected]:text-slate-900 data-[selected]:shadow-lg data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-lg transition-all">
                                    <Calculator className="h-4 w-4 shrink-0 text-indigo-400 data-[selected]:text-slate-900" />
                                    <span className="truncate">2. ค่าใช้จ่ายต่างๆ</span>
                                </TabsTrigger>
                                <TabsTrigger value="grand_totals" className="rounded-xl py-3 px-3 font-bold text-xs sm:text-sm gap-2 text-slate-300 hover:text-white data-[selected]:bg-white data-[selected]:text-slate-900 data-[selected]:shadow-lg data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-lg transition-all">
                                    <PieChart className="h-4 w-4 shrink-0 text-indigo-400 data-[selected]:text-slate-900" />
                                    <span className="truncate">3. รวมยอดต้นทุน</span>
                                </TabsTrigger>
                                <TabsTrigger value="category_totals" className="rounded-xl py-3 px-3 font-bold text-xs sm:text-sm gap-2 text-slate-300 hover:text-white data-[selected]:bg-white data-[selected]:text-slate-900 data-[selected]:shadow-lg data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-lg transition-all">
                                    <FileText className="h-4 w-4 shrink-0 text-indigo-400 data-[selected]:text-slate-900" />
                                    <span className="truncate">4. รายละเอียดต้นทุน</span>
                                </TabsTrigger>
                                <TabsTrigger value="calculation_summary" className="rounded-xl py-3 px-3 font-bold text-xs sm:text-sm gap-2 text-slate-300 hover:text-white data-[selected]:bg-white data-[selected]:text-slate-900 data-[selected]:shadow-lg data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-lg transition-all col-span-2 md:col-span-1">
                                    <TrendingUp className="h-4 w-4 shrink-0 text-indigo-400 data-[selected]:text-slate-900" />
                                    <span className="truncate">5. สรุปการคำนวณ</span>
                                </TabsTrigger>
                            </TabsList>

                            <div id="print-content" className="space-y-10">
                                <TabsContent value="info" className="space-y-10 mt-0 outline-none">
                                    {/* Tour Info Section */}
                         <Card className="border border-slate-200 shadow-sm rounded-2xl bg-white overflow-hidden print:shadow-none print:border">
                            <CardHeader className="pb-4 pt-6 px-8 border-b border-slate-200 bg-slate-50 print:p-4">
                                <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                        <CardTitle className="flex items-center gap-3 text-xl font-bold tracking-tight text-slate-900 print:text-lg">
                                            <div className="p-2.5 bg-slate-900 text-white rounded-xl shadow-sm">
                                                <MapPin className="h-5 w-5" />
                                            </div>
                                            ข้อมูลพื้นฐานของทัวร์
                                        </CardTitle>
                                        <CardDescription className="text-sm font-semibold text-slate-500">กรุณาระบุข้อมูลเบื้องต้นของกลุ่มนักท่องเที่ยว</CardDescription>
                                    </div>
                                    <div className="hidden md:flex items-center gap-2.5 px-4 py-2 rounded-xl bg-indigo-50 border border-indigo-100">
                                        <Users className="h-4 w-4 text-indigo-700" />
                                        <span className="text-xs font-bold text-indigo-900">{tourInfo.numPeople} Travelers (Pax)</span>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="p-8 space-y-6 print:p-4">
                                <div className="grid md:grid-cols-3 gap-6 print:grid-cols-2 print:gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">MOU Contact / ผู้ติดต่อ</Label>
                                        <div className="relative">
                                            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                                            <Input placeholder="ชื่อผู้ติดต่อ" value={tourInfo.mouContact} onChange={e => setTourInfo({...tourInfo, mouContact: e.target.value})} className="pl-10" />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Group Code / รหัสกลุ่ม</Label>
                                        <div className="relative">
                                            <FileText className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                                            <Input placeholder="รหัสกลุ่มทัวร์" value={tourInfo.groupCode} onChange={e => setTourInfo({...tourInfo, groupCode: e.target.value})} className="pl-10 font-bold" />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">ประเทศปลายทาง</Label>
                                        <div className="relative">
                                            <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                                            <Input placeholder="เช่น สปป.ลาว" value={tourInfo.destinationCountry} onChange={e => setTourInfo({...tourInfo, destinationCountry: e.target.value})} className="pl-10" />
                                        </div>
                                    </div>

                                    <div className="border-t border-slate-200 md:col-span-3 pt-2" />

                                    <div className="space-y-1.5 md:col-span-2">
                                        <Label className="text-xs font-bold text-slate-700">โปรแกรมทัวร์ / เส้นทาง</Label>
                                        <Input placeholder="ระบุชื่อโปรแกรมหรือเส้นทาง เช่น ทัวร์เวียงจันทน์-วังเวียง-หลวงพระบาง" value={tourInfo.program} onChange={e => setTourInfo({...tourInfo, program: e.target.value})} />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">ระยะเวลาเดินทาง</Label>
                                        <div className="flex items-center gap-2">
                                            <div className="relative flex-1">
                                                <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                                                <Input placeholder="วันเริ่ม" value={tourInfo.startDate as string || ''} onChange={e => setTourInfo({...tourInfo, startDate: e.target.value})} className="pl-10 text-xs" />
                                            </div>
                                            <span className="text-slate-400 font-bold">-</span>
                                            <div className="relative flex-1">
                                                <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                                                <Input placeholder="วันสิ้นสุด" value={tourInfo.endDate as string || ''} onChange={e => setTourInfo({...tourInfo, endDate: e.target.value})} className="pl-10 text-xs" />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="border-t border-slate-200 md:col-span-3 pt-2" />

                                    <div className="grid grid-cols-2 gap-4 md:col-span-2">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-slate-700">วัน / คืน</Label>
                                            <div className="flex gap-2">
                                                <div className="relative flex-1">
                                                    <Input type="number" value={tourInfo.numDays} onChange={e => setTourInfo({...tourInfo, numDays: Number(e.target.value) || 1})} className="text-center font-bold text-base" />
                                                    <span className="text-[10px] font-bold text-slate-500 block text-center mt-1">Days</span>
                                                </div>
                                                <div className="relative flex-1">
                                                    <Input type="number" value={tourInfo.numNights} onChange={e => setTourInfo({...tourInfo, numNights: Number(e.target.value) || 0})} className="text-center font-bold text-base" />
                                                    <span className="text-[10px] font-bold text-slate-500 block text-center mt-1">Nights</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-slate-700">จำนวนผู้เดินทาง (Pax)</Label>
                                            <Input type="number" value={tourInfo.numPeople} onChange={e => setTourInfo({...tourInfo, numPeople: Number(e.target.value) || 1})} className="text-center font-bold text-base text-indigo-900" />
                                            <span className="text-[10px] font-bold text-slate-500 block text-center mt-1">Travelers</span>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5 md:col-span-3">
                                        <Label className="text-xs font-bold text-slate-700">ข้อมูลเพิ่มเติม / หมายเหตุ</Label>
                                        <Textarea placeholder="ตัวอย่าง กลุ่มครอบครัว, คู่รัก, อาหารฮาลาล, ความต้องการพิเศษ..." className="min-h-[100px] bg-white border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 transition-all rounded-xl p-4 font-semibold text-slate-800" value={tourInfo.travelerInfo} onChange={e => setTourInfo({...tourInfo, travelerInfo: e.target.value})} />
                                    </div>
                                </div>
                                <div className="flex justify-end pt-6 print:hidden">
                                    <Button onClick={() => setActiveTab('costs')} className="rounded-full px-6 h-10 font-bold text-sm shadow-md hover:shadow-lg transition-all bg-slate-900 text-white">
                                        ต่อไป: ป้อนค่าใช้จ่าย
                                        <ArrowRight className="ml-2 h-4 w-4" />
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="costs" className="space-y-8 mt-0 outline-none">
                        {/* Costs Section */}
                        <div className="print:block">
                            <Accordion type="multiple" className="w-full" defaultValue={['ค่าที่พัก', 'ค่าขนส่ง', 'ค่าตั๋วเครื่องบิน', 'ค่าตั๋วรถไฟ', 'ค่าเข้าชมสถานที่', 'ค่าอาหาร', 'ค่าไกด์', 'ค่าเอกสาร', 'ค่าแพ็กเกจต่างประเทศ', 'ค่ากิจกรรม'].map(t => t.toLowerCase().replace(/\s/g, '-'))}>
                                {/* Accommodation */}
                                <CostCategoryContent title="ค่าที่พัก" icon={<BedDouble className="h-5 w-5" />} summary={<CategorySummary totals={accommodationTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.accommodations?.map((acc, index) => (
                                            <Card key={acc.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>ที่พัก</span>
                                                    </CardTitle>
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex flex-wrap justify-end items-center gap-2">
                                                            {Object.entries(getAccommodationItemTotal(acc)).filter(([, v]) => v > 0).map(([curr, val]) => (
                                                                <div key={curr} className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50 border border-indigo-100 shadow-2xs">
                                                                    <span className="text-xs font-bold text-indigo-700">{curr}</span>
                                                                    <span className="text-sm font-extrabold text-indigo-950">{formatNumber(val)}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        <div className="flex items-center gap-1">
                                                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-slate-200/80 text-slate-600" onClick={() => toggleItemVisibility(acc.id)}>
                                                                {itemVisibility[acc.id] === false ? <EyeOff className="h-4 w-4 text-slate-400"/> : <Eye className="h-4 w-4 text-slate-700"/>}
                                                            </Button>
                                                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 transition-colors" onClick={() => deleteItem('accommodations', acc.id)}>
                                                                <Trash2 className="h-4 w-4"/>
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </CardHeader>
                                                {itemVisibility[acc.id] !== false && (
                                                    <CardContent className="p-6 space-y-6">
                                                        <div className="grid md:grid-cols-2 gap-5">
                                                            <div className="space-y-1.5">
                                                                <Label className="text-xs font-bold text-slate-700">ชื่อที่พัก / โรงแรม</Label>
                                                                <Input placeholder="เช่น Vientiane Hotel" value={acc.name} onChange={e => updateItem('accommodations', acc.id, 'name', e.target.value)} />
                                                            </div>
                                                            <div className="space-y-1.5">
                                                                <Label className="text-xs font-bold text-slate-700">วันที่เช็คอิน</Label>
                                                                <div className="relative">
                                                                    <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                                                                    <Input placeholder="เลือกวันที่" value={acc.checkInDate as string || ''} onChange={e => updateItem('accommodations', acc.id, 'checkInDate', e.target.value)} className="pl-10" />
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="border-t border-slate-200 pt-5 space-y-4">
                                                            <div className="flex items-center justify-between">
                                                                <Label className="text-xs font-bold text-slate-800 uppercase tracking-wide">รายละเอียดห้องพัก</Label>
                                                                <Button variant="outline" size="sm" className="h-9 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200 rounded-xl" onClick={() => addRoom(acc.id)}>
                                                                    <PlusCircle className="mr-1.5 h-4 w-4"/>
                                                                    เพิ่มห้อง
                                                                </Button>
                                                            </div>

                                                            <div className="space-y-3">
                                                                <div className="hidden sm:grid grid-cols-12 gap-3 text-xs font-bold text-slate-500 px-3 pb-1">
                                                                    <div className="col-span-2">วันที่</div>
                                                                    <div className="col-span-3">ประเภทห้อง</div>
                                                                    <div className="col-span-2 text-center">จำนวนห้อง</div>
                                                                    <div className="col-span-1 text-center">จำนวนคืน</div>
                                                                    <div className="col-span-2">ราคา/ห้อง</div>
                                                                    <div className="col-span-2">สกุลเงิน</div>
                                                                </div>

                                                                {acc.rooms.map((room) => (
                                                                    <div key={room.id} className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 items-center relative group">
                                                                        <div className="sm:col-span-2 space-y-1 sm:space-y-0">
                                                                            <span className="sm:hidden text-xs font-bold text-slate-500">วันที่:</span>
                                                                            <Input placeholder="วันที่" value={room.date as string || ''} onChange={e => updateRoom(acc.id, room.id, 'date', e.target.value)} className="h-10 text-xs" />
                                                                        </div>
                                                                        <div className="sm:col-span-3 space-y-1 sm:space-y-0">
                                                                            <span className="sm:hidden text-xs font-bold text-slate-500">ประเภท:</span>
                                                                            <Input placeholder="เช่น Twin bed" value={room.type} onChange={e => updateRoom(acc.id, room.id, 'type', e.target.value)} className="h-10 text-xs" />
                                                                        </div>
                                                                        <div className="sm:col-span-2 space-y-1 sm:space-y-0">
                                                                            <span className="sm:hidden text-xs font-bold text-slate-500">ห้อง:</span>
                                                                            <Input type="number" value={room.numRooms} onChange={e => updateRoom(acc.id, room.id, 'numRooms', Number(e.target.value))} className="h-10 text-xs text-center" />
                                                                        </div>
                                                                        <div className="sm:col-span-1 space-y-1 sm:space-y-0">
                                                                            <span className="sm:hidden text-xs font-bold text-slate-500">คืน:</span>
                                                                            <Input type="number" value={room.numNights} onChange={e => updateRoom(acc.id, room.id, 'numNights', Number(e.target.value))} className="h-10 text-xs text-center" />
                                                                        </div>
                                                                        <div className="sm:col-span-2 space-y-1 sm:space-y-0">
                                                                            <span className="sm:hidden text-xs font-bold text-slate-500">ราคา:</span>
                                                                            <Input type="number" value={room.price} onChange={e => updateRoom(acc.id, room.id, 'price', Number(e.target.value))} className="h-10 text-xs" />
                                                                        </div>
                                                                        <div className="sm:col-span-2 flex items-center gap-2">
                                                                            <Select value={room.currency} onValueChange={v => updateRoom(acc.id, room.id, 'currency', v)}>
                                                                                <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                                                                                <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                                    {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                                                </SelectContent>
                                                                            </Select>
                                                                            <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteRoom(acc.id, room.id)}>
                                                                                <Trash2 className="h-4 w-4"/>
                                                                            </Button>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>

                                                            {Object.values(getAccommodationItemTotal(acc)).some(v => v > 0) && (
                                                                <div className="pt-4 border-t border-slate-200 flex flex-wrap gap-x-6 gap-y-2">
                                                                    {Object.entries(getAccommodationItemTotal(acc)).filter(([, v]) => v > 0).map(([curr, val]) => (
                                                                        <div key={curr} className="flex items-baseline gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                                                                            <span className="text-xs font-bold text-slate-500 uppercase">รวม ({curr}):</span>
                                                                            <span className="text-base font-extrabold text-slate-900">{formatNumber(val)}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </CardContent>
                                                )}
                                            </Card>
                                        ))}
                                        <Button onClick={addAccommodation} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มที่พัก
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Transport */}
                                <CostCategoryContent title="ค่าขนส่ง" icon={<Truck className="h-5 w-5" />} summary={<CategorySummary totals={tripTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.trips?.map((trip, index) => (
                                            <Card key={trip.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>รถ / ยานพาหนะ</span>
                                                    </CardTitle>
                                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('trips', trip.id)}>
                                                        <Trash2 className="h-4 w-4"/>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="p-6 grid md:grid-cols-4 gap-5">
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">เส้นทาง / ประเภทรถ</Label>
                                                        <Input placeholder="เช่น เวียงจันทน์ - วังเวียง (รถตู้)" value={trip.route} onChange={e => updateItem('trips', trip.id, 'route', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">วันที่</Label>
                                                        <Input placeholder="เลือกวันที่" value={trip.date as string || ''} onChange={e => updateItem('trips', trip.id, 'date', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จำนวนคัน</Label>
                                                        <Input type="number" value={trip.numVehicles} onChange={e => updateItem('trips', trip.id, 'numVehicles', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จำนวนวัน</Label>
                                                        <Input type="number" value={trip.numDays} onChange={e => updateItem('trips', trip.id, 'numDays', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ราคา / คัน / วัน</Label>
                                                        <Input type="number" value={trip.pricePerVehicle} onChange={e => updateItem('trips', trip.id, 'pricePerVehicle', Number(e.target.value))} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                        <Select value={trip.currency} onValueChange={v => updateItem('trips', trip.id, 'currency', v)}>
                                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                                            <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addTrip} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มค่าขนส่ง
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Flights */}
                                <CostCategoryContent title="ค่าตั๋วเครื่องบิน" icon={<Plane className="h-5 w-5" />} summary={<CategorySummary totals={flightTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.flights?.map((flight, index) => (
                                            <Card key={flight.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>เที่ยวบิน</span>
                                                    </CardTitle>
                                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('flights', flight.id)}>
                                                        <Trash2 className="h-4 w-4"/>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="p-6 grid md:grid-cols-3 gap-5">
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จาก (ต้นทาง)</Label>
                                                        <Input placeholder="เช่น กรุงเทพฯ (BKK)" value={flight.from} onChange={e => updateItem('flights', flight.id, 'from', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">ไป (ปลายทาง)</Label>
                                                        <Input placeholder="เช่น เวียงจันทน์ (VTE)" value={flight.to} onChange={e => updateItem('flights', flight.id, 'to', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">วันที่ออกเดินทาง</Label>
                                                        <Input placeholder="เลือกวันที่" value={flight.departureDate as string || ''} onChange={e => updateItem('flights', flight.id, 'departureDate', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">เวลาออกเดินทาง</Label>
                                                        <Input placeholder="เช่น 10:30 น." value={flight.departureTime} onChange={e => updateItem('flights', flight.id, 'departureTime', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">ราคา / คน</Label>
                                                        <Input type="number" value={flight.pricePerPerson} onChange={e => updateItem('flights', flight.id, 'pricePerPerson', Number(e.target.value))} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จำนวนผู้เดินทาง (คน)</Label>
                                                        <Input type="number" value={flight.numPeople} onChange={e => updateItem('flights', flight.id, 'numPeople', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                        <Select value={flight.currency} onValueChange={v => updateItem('flights', flight.id, 'currency', v)}>
                                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                                            <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addFlight} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มค่าตั๋วเครื่องบิน
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Train Tickets */}
                                <CostCategoryContent title="ค่าตั๋วรถไฟ" icon={<TrainFront className="h-5 w-5" />} summary={<CategorySummary totals={trainTicketTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.trainTickets?.map((ticket, index) => (
                                            <Card key={ticket.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>ตั๋วรถไฟ</span>
                                                    </CardTitle>
                                                    <div className="flex items-center gap-3">
                                                        {getTrainTicketItemTotal(ticket) > 0 && (
                                                            <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50 border border-indigo-100 shadow-2xs">
                                                                <span className="text-xs font-bold text-indigo-700">{ticket.currency}</span>
                                                                <span className="text-sm font-extrabold text-indigo-950">{formatNumber(getTrainTicketItemTotal(ticket))}</span>
                                                            </div>
                                                        )}
                                                        <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('trainTickets', ticket.id)}>
                                                            <Trash2 className="h-4 w-4"/>
                                                        </Button>
                                                    </div>
                                                </CardHeader>
                                                <CardContent className="p-6 grid md:grid-cols-3 gap-5">
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จาก (ต้นทาง)</Label>
                                                        <Input placeholder="เช่น เวียงจันทน์" value={ticket.from} onChange={e => updateItem('trainTickets', ticket.id, 'from', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">ไป (ปลายทาง)</Label>
                                                        <Input placeholder="เช่น หลวงพระบาง" value={ticket.to} onChange={e => updateItem('trainTickets', ticket.id, 'to', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">วันที่เดินทาง</Label>
                                                        <Input placeholder="เลือกวันที่" value={ticket.date as string || ''} onChange={e => updateItem('trainTickets', ticket.id, 'date', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">เวลา</Label>
                                                        <Input placeholder="เช่น 08:00 น." value={ticket.time} onChange={e => updateItem('trainTickets', ticket.id, 'time', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">ราคา / คน</Label>
                                                        <Input type="number" value={ticket.pricePerPerson} onChange={e => updateItem('trainTickets', ticket.id, 'pricePerPerson', Number(e.target.value))} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จำนวนคน</Label>
                                                        <Input type="number" value={ticket.numPeople} onChange={e => updateItem('trainTickets', ticket.id, 'numPeople', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                        <Select value={ticket.currency} onValueChange={v => updateItem('trainTickets', ticket.id, 'currency', v)}>
                                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                                            <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>

                                                    {getTrainTicketItemTotal(ticket) > 0 && (
                                                        <div className="pt-3 border-t border-slate-200 md:col-span-3 flex justify-end">
                                                            <div className="flex items-baseline gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                                                                <span className="text-xs font-bold text-slate-500 uppercase">รวม ({ticket.currency}):</span>
                                                                <span className="text-base font-extrabold text-slate-900">{formatNumber(getTrainTicketItemTotal(ticket))}</span>
                                                            </div>
                                                        </div>
                                                    )}
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addTrainTicket} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มค่าตั๋วรถไฟ
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Entrance Fees */}
                                <CostCategoryContent title="ค่าเข้าชมสถานที่" icon={<Camera className="h-5 w-5" />} summary={<CategorySummary totals={entranceFeeTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.entranceFees?.map((fee, index) => (
                                            <Card key={fee.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>สถานที่</span>
                                                    </CardTitle>
                                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('entranceFees', fee.id)}>
                                                        <Trash2 className="h-4 w-4"/>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="p-6 grid md:grid-cols-4 gap-5">
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ชื่อสถานที่</Label>
                                                        <Input placeholder="เช่น หอพระแก้ว" value={fee.locationName} onChange={e => updateItem('entranceFees', fee.id, 'locationName', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จำนวนสถานที่</Label>
                                                        <Input type="number" value={fee.numLocations} onChange={e => updateItem('entranceFees', fee.id, 'numLocations', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">Pax (จำนวนคน)</Label>
                                                        <Input type="number" value={fee.pax} onChange={e => updateItem('entranceFees', fee.id, 'pax', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ราคาค่าเข้าชม</Label>
                                                        <Input type="number" value={fee.price} onChange={e => updateItem('entranceFees', fee.id, 'price', Number(e.target.value))} />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                        <Select value={fee.currency} onValueChange={v => updateItem('entranceFees', fee.id, 'currency', v)}>
                                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                                            <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addEntranceFee} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มค่าเข้าชม
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Meals */}
                                <CostCategoryContent title="ค่าอาหาร" icon={<UtensilsCrossed className="h-5 w-5" />} summary={<CategorySummary totals={mealTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.meals?.map((meal, index) => (
                                            <Card key={meal.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>รายการอาหาร</span>
                                                    </CardTitle>
                                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('meals', meal.id)}>
                                                        <Trash2 className="h-4 w-4"/>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="p-6 space-y-5">
                                                    <div className="grid md:grid-cols-3 gap-5">
                                                        <div className="space-y-1.5">
                                                            <Label className="text-xs font-bold text-slate-700">ชื่อรายการ / รายละเอียด</Label>
                                                            <Input placeholder="เช่น ค่าอาหารประจำทริป" value={meal.name} onChange={e => updateItem('meals', meal.id, 'name', e.target.value)} />
                                                        </div>
                                                        <div className="space-y-1.5">
                                                            <Label className="text-xs font-bold text-slate-700">วันที่</Label>
                                                            <Input placeholder="เลือกวันที่" value={meal.date as string || ''} onChange={e => updateItem('meals', meal.id, 'date', e.target.value)} />
                                                        </div>
                                                        <div className="space-y-1.5">
                                                            <Label className="text-xs font-bold text-slate-700">Pax (จำนวนคน)</Label>
                                                            <Input type="number" value={meal.pax} onChange={e => updateItem('meals', meal.id, 'pax', Number(e.target.value))} className="text-center" />
                                                        </div>
                                                    </div>

                                                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-3 gap-4">
                                                        <div className="space-y-1">
                                                            <Label className="text-xs font-bold text-slate-700">เช้า (มื้อ)</Label>
                                                            <Input type="number" value={meal.breakfast} onChange={e => updateItem('meals', meal.id, 'breakfast', Number(e.target.value))} className="text-center h-10" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-xs font-bold text-slate-700">เที่ยง (มื้อ)</Label>
                                                            <Input type="number" value={meal.lunch} onChange={e => updateItem('meals', meal.id, 'lunch', Number(e.target.value))} className="text-center h-10" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-xs font-bold text-slate-700">เย็น (มื้อ)</Label>
                                                            <Input type="number" value={meal.dinner} onChange={e => updateItem('meals', meal.id, 'dinner', Number(e.target.value))} className="text-center h-10" />
                                                        </div>
                                                    </div>

                                                    <div className="grid md:grid-cols-2 gap-5">
                                                        <div className="space-y-1.5">
                                                            <Label className="text-xs font-bold text-slate-700">ราคา / มื้อ / คน</Label>
                                                            <Input type="number" value={meal.pricePerMeal} onChange={e => updateItem('meals', meal.id, 'pricePerMeal', Number(e.target.value))} />
                                                        </div>
                                                        <div className="space-y-1.5">
                                                            <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                            <Select value={meal.currency} onValueChange={v => updateItem('meals', meal.id, 'currency', v)}>
                                                                <SelectTrigger><SelectValue /></SelectTrigger>
                                                                <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                    {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addMealCost} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มค่าอาหาร
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Guide */}
                                <CostCategoryContent title="ค่าไกด์" icon={<Users className="h-5 w-5" />} summary={<CategorySummary totals={guideTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.guides?.map((guide, index) => (
                                            <Card key={guide.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>ไกด์</span>
                                                    </CardTitle>
                                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('guides', guide.id)}>
                                                        <Trash2 className="h-4 w-4"/>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="p-6 grid md:grid-cols-4 gap-5">
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ชื่อไกด์ / ท้องถิ่น</Label>
                                                        <Input placeholder="เช่น ไกด์ท้องถิ่นลาว" value={guide.guideName} onChange={e => updateItem('guides', guide.id, 'guideName', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">วันที่</Label>
                                                        <Input placeholder="เลือกวันที่" value={guide.date as string || ''} onChange={e => updateItem('guides', guide.id, 'date', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จำนวนคน (ไกด์)</Label>
                                                        <Input type="number" value={guide.numGuides} onChange={e => updateItem('guides', guide.id, 'numGuides', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">จำนวนวัน</Label>
                                                        <Input type="number" value={guide.numDays} onChange={e => updateItem('guides', guide.id, 'numDays', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ราคา / วัน</Label>
                                                        <Input type="number" value={guide.pricePerDay} onChange={e => updateItem('guides', guide.id, 'pricePerDay', Number(e.target.value))} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                        <Select value={guide.currency} onValueChange={v => updateItem('guides', guide.id, 'currency', v)}>
                                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                                            <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addGuideFee} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มค่าไกด์
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Documents */}
                                <CostCategoryContent title="ค่าเอกสาร" icon={<FileText className="h-5 w-5" />} summary={<CategorySummary totals={documentTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.documents?.map((doc, index) => (
                                            <Card key={doc.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>เอกสาร</span>
                                                    </CardTitle>
                                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('documents', doc.id)}>
                                                        <Trash2 className="h-4 w-4"/>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="p-6 grid md:grid-cols-4 gap-5">
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ชื่อเอกสาร / รายการ</Label>
                                                        <Input placeholder="เช่น ค่าทำวีซ่า" value={doc.documentName} onChange={e => updateItem('documents', doc.id, 'documentName', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">วันที่</Label>
                                                        <Input placeholder="เลือกวันที่" value={doc.date as string || ''} onChange={e => updateItem('documents', doc.id, 'date', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">Pax (จำนวนคน)</Label>
                                                        <Input type="number" value={doc.pax} onChange={e => updateItem('documents', doc.id, 'pax', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ราคา</Label>
                                                        <Input type="number" value={doc.price} onChange={e => updateItem('documents', doc.id, 'price', Number(e.target.value))} />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                        <Select value={doc.currency} onValueChange={v => updateItem('documents', doc.id, 'currency', v)}>
                                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                                            <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addDocumentFee} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มค่าเอกสาร
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Overseas Package */}
                                <CostCategoryContent title="ค่าแพ็กเกจต่างประเทศ" icon={<Earth className="h-5 w-5" />} summary={<CategorySummary totals={overseasPackageTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.overseasPackages?.map((pkg, index) => (
                                            <Card key={pkg.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>แพ็กเกจ</span>
                                                    </CardTitle>
                                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('overseasPackages', pkg.id)}>
                                                        <Trash2 className="h-4 w-4"/>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="p-6 grid md:grid-cols-4 gap-5">
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ชื่อแพ็กเกจ</Label>
                                                        <Input placeholder="เช่น ทัวร์ต่างประเทศ" value={pkg.name} onChange={e => updateItem('overseasPackages', pkg.id, 'name', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">วันที่</Label>
                                                        <Input placeholder="เลือกวันที่" value={pkg.date as string || ''} onChange={e => updateItem('overseasPackages', pkg.id, 'date', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ราคา</Label>
                                                        <Input type="number" value={pkg.price} onChange={e => updateItem('overseasPackages', pkg.id, 'price', Number(e.target.value))} />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                        <Select value={pkg.currency} onValueChange={v => updateItem('overseasPackages', pkg.id, 'currency', v)}>
                                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                                            <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addOverseasPackage} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มแพ็กเกจ
                                        </Button>
                                    </div>
                                </CostCategoryContent>

                                {/* Activities */}
                                <CostCategoryContent title="ค่ากิจกรรม" icon={<Bike className="h-5 w-5" />} summary={<CategorySummary totals={activityTotals} />}>
                                    <div className="space-y-4">
                                        {allCosts.activities?.map((activity, index) => (
                                            <Card key={activity.id} className="border border-slate-200 shadow-sm rounded-2xl overflow-hidden bg-white">
                                                <CardHeader className="flex-row items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                                                    <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2.5">
                                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <span>กิจกรรม</span>
                                                    </CardTitle>
                                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => deleteItem('activities', activity.id)}>
                                                        <Trash2 className="h-4 w-4"/>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="p-6 grid md:grid-cols-4 gap-5">
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ชื่อกิจกรรม</Label>
                                                        <Input placeholder="เช่น ล่องเรือแม่น้ำโขง" value={activity.name} onChange={e => updateItem('activities', activity.id, 'name', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">วันที่</Label>
                                                        <Input placeholder="เลือกวันที่" value={activity.date as string || ''} onChange={e => updateItem('activities', activity.id, 'date', e.target.value)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-bold text-slate-700">Pax (จำนวนคน)</Label>
                                                        <Input type="number" value={activity.pax} onChange={e => updateItem('activities', activity.id, 'pax', Number(e.target.value))} className="text-center" />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">ราคา</Label>
                                                        <Input type="number" value={activity.price} onChange={e => updateItem('activities', activity.id, 'price', Number(e.target.value))} />
                                                    </div>
                                                    <div className="space-y-1.5 md:col-span-2">
                                                        <Label className="text-xs font-bold text-slate-700">สกุลเงิน</Label>
                                                        <Select value={activity.currency} onValueChange={v => updateItem('activities', activity.id, 'currency', v)}>
                                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                                            <SelectContent className="border border-slate-200 shadow-xl rounded-xl">
                                                                {Object.keys(currencySymbols).map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                        <Button onClick={addActivity} variant="outline" className="w-full h-11 border-2 border-dashed border-slate-300 hover:border-indigo-600 hover:bg-indigo-50/50 text-indigo-700 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-sm">
                                            <PlusCircle className="h-4 w-4" />
                                            เพิ่มกิจกรรม
                                        </Button>
                                    </div>
                                </CostCategoryContent>
                            </Accordion>
                            <div className="flex justify-between pt-6 print:hidden">
                                <Button variant="outline" onClick={() => setActiveTab('info')} className="rounded-full px-6 h-10 font-black text-sm border-2 transition-all">
                                    <ArrowLeft className="mr-2 h-4 w-4" />
                                    กลับคืน
                                </Button>
                                <Button onClick={() => setActiveTab('grand_totals')} className="rounded-full px-6 h-10 font-black text-sm shadow-lg shadow-black/20 hover:shadow-xl transition-all">
                                    ต่อไป: รวมยอดต้นทุน
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </TabsContent>

                                <TabsContent value="grand_totals" className="space-y-10 mt-0 outline-none">
                                    {/* Grand Totals Section */}
                                    <div className="max-w-3xl mx-auto w-full">
                                        <Card className="border-none shadow-soft rounded-[2rem] bg-white overflow-hidden">
                                            <CardHeader className="pb-4 pt-6 px-6 border-b bg-muted/5">
                                                <CardTitle className="text-lg font-black tracking-tight flex items-center gap-3">
                                                    <div className="p-1.5 bg-black/10 rounded-lg text-black">
                                                        <Calculator className="h-4 w-4" />
                                                    </div>
                                                    รวมยอดต้นทุน (Grand Totals)
                                                </CardTitle>
                                            </CardHeader>
                                            <CardContent className="p-8">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                    {(Object.keys(grandTotals) as Currency[]).map(currency => (
                                                        <div key={currency} className="p-8 rounded-3xl bg-muted/30 border border-transparent hover:border-black/20 transition-all hover:shadow-md group">
                                                            <p className="text-xs font-black uppercase tracking-[0.2em] text-foreground mb-3 group-hover:text-black transition-colors">{currency}</p>
                                                            <p className="text-4xl font-black tracking-tighter">{formatNumber(grandTotals[currency])}</p>
                                                        </div>
                                                    ))}
                                                </div>
                                            </CardContent>
                                        </Card>
                                    </div>
                                    <div className="flex justify-between pt-6 print:hidden">
                                        <Button variant="outline" onClick={() => setActiveTab('costs')} className="rounded-full px-6 h-10 font-black text-sm border-2 transition-all">
                                            <ArrowLeft className="mr-2 h-4 w-4" />
                                            กลับคืน
                                        </Button>
                                        <Button onClick={() => setActiveTab('category_totals')} className="rounded-full px-6 h-10 font-black text-sm shadow-lg shadow-black/20 hover:shadow-xl transition-all">
                                            ต่อไป: รายละเอียดต้นทุน
                                            <ArrowRight className="ml-2 h-4 w-4" />
                                        </Button>
                                    </div>
                                </TabsContent>

                                <TabsContent value="category_totals" className="space-y-10 mt-0 outline-none">
                                    {/* Category Totals Section */}
                                    <div className="max-w-4xl mx-auto w-full">
                                        <TotalCostCard totalsByCategory={totalsByCategory} />
                                    </div>
                                    <div className="flex justify-between pt-6 print:hidden">
                                        <Button variant="outline" onClick={() => setActiveTab('grand_totals')} className="rounded-full px-6 h-10 font-black text-sm border-2 transition-all">
                                            <ArrowLeft className="mr-2 h-4 w-4" />
                                            กลับคืน
                                        </Button>
                                        <Button onClick={() => setActiveTab('calculation_summary')} className="rounded-full px-6 h-10 font-black text-sm shadow-lg shadow-black/20 hover:shadow-xl transition-all">
                                            ต่อไป: สรุปการคำนวณ
                                            <ArrowRight className="ml-2 h-4 w-4" />
                                        </Button>
                                    </div>
                                </TabsContent>

                                <TabsContent value="calculation_summary" className="space-y-10 mt-0 outline-none">
                                    {/* Calculation Summary Section */}
                                    <div className="max-w-3xl mx-auto w-full">
                                        <ExchangeRateCard 
                                            totalCost={grandTotals} 
                                            rates={exchangeRates} 
                                            onRatesChange={setExchangeRates}
                                            profitPercentage={profitPercentage}
                                            onProfitPercentageChange={setProfitPercentage}
                                            numPeople={tourInfo.numPeople}
                                        />
                                    </div>
                                    <div className="flex justify-between pt-6 print:hidden">
                                        <Button variant="outline" onClick={() => setActiveTab('category_totals')} className="rounded-full px-6 h-10 font-black text-sm border-2 transition-all">
                                            <ArrowLeft className="mr-2 h-4 w-4" />
                                            กลับคืน
                                        </Button>
                                        <Button onClick={handleSaveCalculation} className="rounded-full px-6 h-10 font-black text-sm shadow-lg shadow-black/20 hover:shadow-xl transition-all">
                                            <Save className="mr-2 h-4 w-4" />
                                            บันทึกข้อมูล
                                        </Button>
                                    </div>
                                </TabsContent>
                            </div>
                        </Tabs>
                    </div>

                    {/* Print Optimized Layout - Visible ONLY when printing */}
                    <div className="hidden print:block w-full max-w-5xl mx-auto py-4 space-y-6">
                        {/* Compact Header */}
                        <div className="flex justify-between items-end border-b-4 border-black pb-4 mb-2">
                            <div className="text-left">
                                <h1 className="text-3xl font-black uppercase tracking-tighter text-black">SUMMARY REPORT</h1>
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.3em]">Tour Cost Calculation</p>
                            </div>
                            <div className="text-right space-y-1">
                                <div className="flex items-center justify-end gap-2">
                                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Code:</span>
                                    <span className="text-sm font-black text-black">{tourInfo.groupCode || '-'}</span>
                                </div>
                                <div className="flex items-center justify-end gap-2">
                                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">MOU:</span>
                                    <span className="text-sm font-black text-black">{tourInfo.mouContact || '-'}</span>
                                </div>
                            </div>
                        </div>

                        {/* Row 1: Basic Info & Grand Totals Side by Side */}
                        <div className="grid grid-cols-12 gap-6">
                            {/* 1. ข้อมูลพื้นฐานของทัวร์ */}
                            <div className="col-span-12 lg:col-span-7">
                                <div className="border border-black/10 rounded-2xl overflow-hidden">
                                    <div className="bg-black/5 px-4 py-2 border-b border-black/10">
                                        <p className="text-[10px] font-black uppercase tracking-widest">1. Basic Information</p>
                                    </div>
                                    <div className="p-4 grid grid-cols-2 gap-x-6 gap-y-3">
                                        <div className="col-span-2">
                                            <p className="text-[8px] font-black text-muted-foreground uppercase">Program</p>
                                            <p className="text-sm font-black">{tourInfo.program || '-'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[8px] font-black text-muted-foreground uppercase">Destination</p>
                                            <p className="text-sm font-black">{tourInfo.destinationCountry || '-'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[8px] font-black text-muted-foreground uppercase">Pax</p>
                                            <p className="text-sm font-black">{tourInfo.numPeople} People</p>
                                        </div>
                                        <div>
                                            <p className="text-[8px] font-black text-muted-foreground uppercase">Duration</p>
                                            <p className="text-sm font-black">{tourInfo.numDays} Days / {tourInfo.numNights} Nights</p>
                                        </div>
                                        <div>
                                            <p className="text-[8px] font-black text-muted-foreground uppercase">Period</p>
                                            <p className="text-sm font-black">{tourInfo.startDate || '-'} - {tourInfo.endDate || '-'}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* 2. รวมยอดต้นทุน (Grand Totals) */}
                            <div className="col-span-12 lg:col-span-5">
                                <div className="border border-black/10 rounded-2xl overflow-hidden h-full">
                                    <div className="bg-black/5 px-4 py-2 border-b border-black/10">
                                        <p className="text-[10px] font-black uppercase tracking-widest">2. Grand Totals</p>
                                    </div>
                                    <div className="p-4 grid grid-cols-2 gap-3">
                                        {(Object.keys(grandTotals) as Currency[]).filter(c => grandTotals[c] > 0).map(curr => (
                                            <div key={curr} className="p-2 rounded-xl bg-muted/30 border border-black/5 flex flex-col items-center justify-center">
                                                <p className="text-[8px] font-black uppercase text-muted-foreground">{curr}</p>
                                                <p className="text-base font-black text-black">{formatNumber(grandTotals[curr])}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 3. สรุปตามหมวดหมู่ */}
                        <div className="print-no-break">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] mb-3 px-1">3. Cost Breakdown by Category</h3>
                            <TotalCostCard totalsByCategory={totalsByCategory} />
                        </div>

                        {/* 4. สรุปการคำนวณ */}
                        <div className="print-no-break pt-4 border-t-2 border-dashed border-black/10">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] mb-4 px-1">4. Final Calculation & Profit Analysis</h3>
                            <ExchangeRateCard 
                                totalCost={grandTotals} 
                                rates={exchangeRates} 
                                onRatesChange={setExchangeRates}
                                profitPercentage={profitPercentage}
                                onProfitPercentageChange={setProfitPercentage}
                                numPeople={tourInfo.numPeople}
                            />
                        </div>

                        {/* Print Footer */}
                        <div className="pt-10 flex justify-between items-center opacity-50 text-[8px] font-black uppercase tracking-widest">
                            <p>Generated on {new Date().toLocaleDateString('th-TH')}</p>
                            <p>Confidential Business Document</p>
                            <p>Page 1 of 1</p>
                        </div>
                    </div>
                </div>
            </main>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="rounded-[2rem] border-none shadow-premium p-10 max-w-md">
                    <AlertDialogHeader className="space-y-4">
                        <AlertDialogTitle className="text-2xl font-black tracking-tight">ยืนยันการลบข้อมูล?</AlertDialogTitle>
                        <AlertDialogDescription className="text-muted-foreground font-medium">
                            คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลการคำนวณนี้? การดำเนินการนี้ไม่สามารถย้อนกลับได้
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-10 gap-4">
                        <AlertDialogCancel 
                            variant="outline"
                            size="default"
                            className="h-12 rounded-2xl px-6 font-black border-black/10 hover:bg-black/5 transition-all text-black"
                        >
                            ยกเลิก
                        </AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={handleDeleteCalculation}
                            className="h-12 rounded-2xl px-6 font-black bg-red-600 hover:bg-red-700 text-white shadow-xl shadow-red-600/20 transition-all"
                        >
                            ยืนยันการลบ
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
