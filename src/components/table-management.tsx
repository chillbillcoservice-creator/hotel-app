
"use client";

import * as React from 'react';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useFirestore } from '@/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import type { Table as TableType, TableStatus, Order, Bill, CustomerOrder, OrderItem, Customer } from '@/lib/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { PlusCircle, Trash2, LayoutTemplate, Sparkles, Users, CheckCircle2, Bookmark, Printer, Repeat, Edit, SparklesIcon, UserCheck, BookmarkX, Eye, X, BookMarked, Armchair, QrCode, BellDot, Check, CookingPot, BedDouble, Key, CreditCard, Backpack, Clock } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { format, isSameDay, formatDistanceToNow, formatDistanceToNowStrict, isAfter, startOfWeek, startOfMonth } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Input } from './ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from './ui/alert-dialog';
import { generateReceipt } from '@/ai/flows/dynamic-receipt-discount-reasoning';
import { useLanguage } from '@/contexts/language-context';
import LostAndFound from './lost-and-found';

const statusBaseColors: Record<TableStatus, string> = {
  Available: 'bg-emerald-500 hover:bg-emerald-600', // Vacant (Green)
  Occupied: 'bg-rose-500 hover:bg-rose-600', // Occupied (Red)
  Reserved: 'bg-amber-500 hover:bg-amber-600', // Booked (Gold)
  Cleaning: 'bg-blue-400 hover:bg-blue-500', // Cleaning (Blue)
};

const getDynamicColor = (status: TableStatus) => {
  return statusBaseColors[status];
};

const statusIcons: Record<TableStatus, React.ElementType> = {
  Available: CheckCircle2,
  Occupied: Users,
  Reserved: Bookmark,
  Cleaning: Sparkles,
};
function TableQrDialog({
  isOpen,
  onOpenChange,
  table,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  table: TableType | null;
}) {
  const [baseUrl, setBaseUrl] = useState('');
  const { t } = useLanguage();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setBaseUrl(window.location.origin);
    }
  }, []);

  if (!table) return null;

  const orderUrl = `${baseUrl}/order/${table.id}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(orderUrl)}`;

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>QR Code for Room ${table.id}</title>
            <style>
              body { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: sans-serif; }
              img { max-width: 80%; }
              h1 { font-size: 3rem; }
            </style>
          </head>
          <body>
            <h1>Room ${table.id}</h1>
            <img src="${qrUrl}" alt="QR Code for Room ${table.id}" />
            <script>
              window.onload = function() {
                window.print();
                window.close();
              }
            </script>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>QR Code for Room ${table.id}</DialogTitle>
          <DialogDescription>
            Scan this code to view the menu and order.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center justify-center py-8">
          <img src={qrUrl} alt={`QR Code for Room ${table.id}`} />
          <a href={orderUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-muted-foreground mt-2 hover:underline">{orderUrl}</a>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('Close')}</Button>
          <Button onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" /> {t('Print QR Code')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface TableManagementProps {
  tables: TableType[];
  orders: Order[];
  billHistory: Bill[];
  updateTableStatus: (tableIds: number[], status: TableStatus, reservationDetails?: TableType['reservationDetails'], currentGuest?: TableType['currentGuest']) => void;
  updateTableDetails: (tableId: number, details: { name?: string, seats?: number, tariff?: number }) => void;
  addTable: (customId?: number | { start: number, count: number } | { id: number, name: string }) => void;
  removeLastTable: () => void;
  occupancyCount: Record<number, number>;
  onEditOrder: (order: Order) => void;
  onCreateOrder: (tableId: number) => void;
  onAcceptCustomerOrder: (tableId: number, items: OrderItem[]) => void;
  showOccupancy: boolean;
  setShowOccupancy: React.Dispatch<React.SetStateAction<boolean>>;
  initialSelectedTableId?: number | null;
  showTableDetailsOnPOS: boolean;
  setShowTableDetailsOnPOS: React.Dispatch<React.SetStateAction<boolean>>;
  showReservationTimeOnPOS: boolean;
  setShowReservationTimeOnPOS: React.Dispatch<React.SetStateAction<boolean>>;
  customerOrders: CustomerOrder[];
  onOrderCreated: (order: Order) => void;
  customers: Customer[];
  setCustomers: (customers: Customer[]) => void;
  currency: string;
}

function CheckInDialog({
  isOpen,
  onOpenChange,
  room,
  onSubmit,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  room: TableType | null;
  onSubmit: (guestDetails: NonNullable<TableType['currentGuest']>) => void;
}) {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [purpose, setPurpose] = useState('');
  const [guestsCount, setGuestsCount] = useState('1');
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [tariff, setTariff] = useState('');

  useEffect(() => {
    if (isOpen && room) {
      if (room.reservationDetails) {
        setName(room.reservationDetails.name || '');
        setMobile(room.reservationDetails.mobile || '');
      } else {
        setName('');
        setMobile('');
        setEmail('');
        setOrigin('');
        setDestination('');
        setPurpose('');
        setGuestsCount('1');
        setAdvanceAmount('');
        setTariff(room.tariff ? String(room.tariff) : '');
      }
    }
  }, [isOpen, room]);

  const { t } = useLanguage();

  const handleSubmit = () => {
    onSubmit({
      name,
      mobile,
      email,
      origin,
      destination,
      purpose,
      guestsCount: parseInt(guestsCount) || 1,
      advanceAmount: parseFloat(advanceAmount) || 0,
      tariff: parseFloat(tariff) || 0,
      checkInTime: new Date(),
    });
    onOpenChange(false);
  };

  if (!room) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Guest Check-In - Room {room.id}</DialogTitle>
          <DialogDescription>
            Enter guest details to check them in.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-6 py-4">
          <div className="space-y-2">
            <Label htmlFor="checkin-name">Full Name</Label>
            <Input id="checkin-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="checkin-mobile">Phone Number</Label>
            <Input id="checkin-mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Phone Number" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="checkin-email">Email Address</Label>
            <Input id="checkin-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (Optional)" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="checkin-purpose">Purpose of Visit</Label>
            <Input id="checkin-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Business / Leisure / etc." />
          </div>
          <div className="space-y-2">
            <Label htmlFor="checkin-origin">Coming From</Label>
            <Input id="checkin-origin" value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="City / State" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="checkin-dest">Going To</Label>
            <Input id="checkin-dest" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="City / State" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="checkin-guests">Number of Guests</Label>
            <div className="relative">
              <Users className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input id="checkin-guests" type="number" value={guestsCount} onChange={(e) => setGuestsCount(e.target.value)} min="1" className="pl-9" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="checkin-advance">Advance Payment</Label>
            <div className="relative">
              <CreditCard className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input id="checkin-advance" type="number" value={advanceAmount} onChange={(e) => setAdvanceAmount(e.target.value)} placeholder="Advance" className="pl-9" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="checkin-tariff">Room Tariff (Per Day)</Label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-muted-foreground text-sm font-bold">Rs.</span>
              <Input id="checkin-tariff" type="number" value={tariff} onChange={(e) => setTariff(e.target.value)} placeholder="Tariff" className="pl-10" />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!name} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            <UserCheck className="mr-2 h-4 w-4" /> Check In Guest
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelReservationDialog({
  isOpen,
  onOpenChange,
  tables,
  updateTableStatus,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  tables: TableType[];
  updateTableStatus: (tableIds: number[], status: TableStatus, reservationDetails?: TableType['reservationDetails']) => void;
}) {
  const { toast } = useToast();
  const { t } = useLanguage();
  const [selectedTableToCancel, setSelectedTableToCancel] = useState<string>('');

  const reservedTables = tables.filter(t => t.status === 'Reserved');

  const handleCancelReservation = () => {
    if (!selectedTableToCancel) {
      toast({
        variant: 'destructive',
        title: 'No Room Selected',
        description: 'Please select a reservation to cancel.',
      });
      return;
    }

    const tableId = parseInt(selectedTableToCancel, 10);
    updateTableStatus([tableId], 'Available', undefined);

    toast({
      title: 'Reservation Cancelled',
      description: `The reservation for Room ${tableId} has been cancelled.`,
    });

    setSelectedTableToCancel('');
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Cancel Reservation')}</DialogTitle>
          <DialogDescription>
            {t('Select a reserved room to cancel its booking.')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <Label htmlFor="cancel-reservation-select">Select Reservation</Label>
          <Select value={selectedTableToCancel} onValueChange={setSelectedTableToCancel}>
            <SelectTrigger id="cancel-reservation-select">
              <SelectValue placeholder="Select a booked room..." />
            </SelectTrigger>
            <SelectContent>
              {reservedTables.length > 0 ? (
                reservedTables.map(table => (
                  <SelectItem key={table.id} value={String(table.id)}>
                    Room {table.id} - {table.reservationDetails?.name} at {table.reservationDetails?.time}
                  </SelectItem>
                ))
              ) : (
                <div className="px-2 py-4 text-center text-sm text-muted-foreground">
                  No rooms are currently reserved.
                </div>
              )}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button variant="destructive" onClick={handleCancelReservation} disabled={!selectedTableToCancel}>
            Confirm Cancellation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EditTableDetailsDialog({
  isOpen,
  onOpenChange,
  tables,
  onSave
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  tables: TableType[];
  onSave: (tableId: number, details: { name: string, seats: number, tariff: number }) => void;
}) {
  const [selectedTableId, setSelectedTableId] = useState('');
  const [name, setName] = useState('');
  const [seats, setSeats] = useState('');
  const [tariff, setTariff] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSelectedTableId('');
      setName('');
      setSeats('');
      setTariff('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (selectedTableId) {
      const table = tables.find(t => String(t.id) === selectedTableId);
      if (table) {
        setName(table.name || '');
        setSeats(table.seats ? String(table.seats) : '');
        setTariff(table.tariff ? String(table.tariff) : '');
      }
    }
  }, [selectedTableId, tables]);

  const handleSave = () => {
    if (selectedTableId) {
      onSave(Number(selectedTableId), {
        name,
        seats: Number(seats) || 0,
        tariff: Number(tariff) || 0
      });
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Room Details</DialogTitle>
          <DialogDescription>
            Select a room to set a custom name and occupant count.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="table-select">Select Room</Label>
            <Select value={selectedTableId} onValueChange={setSelectedTableId}>
              <SelectTrigger id="table-select">
                <SelectValue placeholder="Select a room..." />
              </SelectTrigger>
              <SelectContent>
                {tables.map(table => (
                  <SelectItem key={table.id} value={String(table.id)}>
                    Room {table.id} {table.name ? `(${table.name})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selectedTableId && (
            <>
              <div className="space-y-2">
                <Label htmlFor="table-name">Room Name (Optional)</Label>
                <Input
                  id="table-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Honeymoon Suite, Deluxe"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="table-seats">Max Occupancy (Optional)</Label>
                <Input
                  id="table-seats"
                  type="number"
                  value={seats}
                  onChange={(e) => setSeats(e.target.value)}
                  placeholder="e.g., 2"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="table-tariff">Default Room Tariff (Daily)</Label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-muted-foreground text-sm font-bold">Rs.</span>
                  <Input
                    id="table-tariff"
                    type="number"
                    value={tariff}
                    onChange={(e) => setTariff(e.target.value)}
                    placeholder="e.g., 2500"
                    className="pl-10"
                  />
                </div>
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={!selectedTableId}>Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function TableManagement({ tables, orders, billHistory, updateTableStatus, updateTableDetails, addTable, removeLastTable, occupancyCount, onEditOrder, showOccupancy, setShowOccupancy, initialSelectedTableId, onCreateOrder, onAcceptCustomerOrder, showTableDetailsOnPOS, setShowTableDetailsOnPOS, showReservationTimeOnPOS, setShowReservationTimeOnPOS, customerOrders, onOrderCreated, customers, setCustomers, currency = 'Rs.' }: TableManagementProps) {
  const [selectedTable, setSelectedTable] = useState<TableType | null>(null);
  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [selectedTables, setSelectedTables] = useState<number[]>([]);
  const [isLayoutManagerOpen, setIsLayoutManagerOpen] = useState(false);
  const [filter, setFilter] = useState<TableStatus | 'All'>('All');
  const [hoveredStatus, setHoveredStatus] = useState<TableStatus | null>(null);
  const [isBillHistoryDialogOpen, setIsBillHistoryDialogOpen] = useState(false);
  const [billsForDialog, setBillsForDialog] = useState<Bill[]>([]);
  const { toast } = useToast();
  const { t } = useLanguage();
  const [reservedTableAction, setReservedTableAction] = useState<TableType | null>(null);
  const [occupiedTableAction, setOccupiedTableAction] = useState<TableType | null>(null);
  const [availableTableAction, setAvailableTableAction] = useState<TableType | null>(null);
  const [isEditDetailsDialogOpen, setIsEditDetailsDialogOpen] = useState(false);
  const [tableForQr, setTableForQr] = useState<TableType | null>(null);
  const [isQrDialogOpen, setIsQrDialogOpen] = useState(false);
  const [isCheckInDialogOpen, setIsCheckInDialogOpen] = useState(false);
  const [checkInRoom, setCheckInRoom] = useState<TableType | null>(null);
  const [isLostAndFoundOpen, setIsLostAndFoundOpen] = useState(false);
  const [performanceTimeframe, setPerformanceTimeframe] = useState<'today' | 'week' | 'month'>('today');

  const [newRoomId, setNewRoomId] = useState('');
  const [newRoomName, setNewRoomName] = useState('');

  const [reservationName, setReservationName] = useState('');
  const [reservationSalutation, setReservationSalutation] = useState('Mr.');
  const [reservationMobile, setReservationMobile] = useState('');
  const [reservationTime, setReservationTime] = useState({ hour: '12', minute: '00', period: 'PM' });
  const [reservationTableId, setReservationTableId] = useState<string>('');
  const [isCancelReservationDialogOpen, setIsCancelReservationDialogOpen] = useState(false);

  const db = useFirestore();
  const reservationNameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialSelectedTableId) {
      const table = tables.find(t => t.id === initialSelectedTableId);
      if (table) {
        setSelectedTable(table);
      }
    }
  }, [initialSelectedTableId, tables]);

  const filteredTables = tables.filter(table => filter === 'All' || table.status === filter);
  const availableTables = useMemo(() => tables.filter(t => t.status === 'Available'), [tables]);
  const reservedTables = useMemo(() => tables.filter(t => t.status === 'Reserved'), [tables]);

  const tablePerformanceData = useMemo(() => {
    const now = new Date();
    const filteredBills = billHistory.filter(bill => {
      if (!bill.timestamp) return false;
      const billDate = new Date(bill.timestamp);
      if (performanceTimeframe === 'today') {
        return isSameDay(billDate, now);
      } else if (performanceTimeframe === 'week') {
        const weekStart = startOfWeek(now, { weekStartsOn: 1 }); // Start from Monday
        return isAfter(billDate, weekStart) || isSameDay(billDate, weekStart);
      } else if (performanceTimeframe === 'month') {
        const monthStart = startOfMonth(now);
        return isAfter(billDate, monthStart) || isSameDay(billDate, monthStart);
      }
      return false;
    });

    return tables.map(table => {
      const billsForTable = filteredBills.filter(bill => String(bill.tableId) === String(table.id));
      const turnover = billsForTable.length;
      const revenue = billsForTable.reduce((sum, bill) => sum + bill.total, 0);

      const avgDuration = turnover > 0 ? billsForTable.reduce((sum, bill) => {
        const start = bill.createdAt;
        const end = bill.completedAt;
        if (start && end) {
          return sum + (new Date(end).getTime() - new Date(start).getTime());
        }
        return sum;
      }, 0) / turnover / 60000 : 0;

      const aov = turnover > 0 ? revenue / turnover : 0;

      return { id: table.id, turnover, revenue, avgDuration, aov, bills: billsForTable };
    });
  }, [tables, billHistory, performanceTimeframe]);

  const handleTableClick = (table: TableType) => {
    if (selectedTables.length > 0) {
      handleCheckboxChange(table.id, !selectedTables.includes(table.id));
      return;
    }

    if (table.status === 'Available') {
      setAvailableTableAction(table);
    } else if (table.status === 'Occupied') {
      setOccupiedTableAction(table);
    } else if (table.status === 'Reserved') {
      setReservedTableAction(table);
    } else {
      updateTableStatus([table.id], 'Available', undefined);
    }
  };

  const handleOpenCheckIn = (room: TableType) => {
    setCheckInRoom(room);
    setIsCheckInDialogOpen(true);
    setAvailableTableAction(null); // Close the quick action modal
  };

  const onCheckInSubmit = (guestDetails: NonNullable<TableType['currentGuest']>) => {
    if (checkInRoom) {
      const tableId = checkInRoom.id;
      // Start an order/stay session for the room
      const allOrderIds = [
        ...orders.map(o => parseInt(o.id)).filter(id => !isNaN(id)),
        ...billHistory.map(b => parseInt(b.id)).filter(id => !isNaN(id)),
      ];
      const maxId = Math.max(0, ...allOrderIds);
      const newId = (maxId + 1).toString();
      const newOrder: Order = {
        id: newId,
        items: [],
        tableId: tableId,
        status: 'In Preparation',
        orderType: 'Dine-In',
        createdAt: new Date(),
      };
      onOrderCreated(newOrder);

      // Add to customers db if new
      const existingCustomer = customers.find(c => c.phone === guestDetails.mobile);
      if (guestDetails.mobile && !existingCustomer) {
        const newCustomer: Customer = {
          id: guestDetails.mobile,
          name: guestDetails.name,
          phone: guestDetails.mobile,
          email: guestDetails.email,
          address: guestDetails.origin,
          firstSeen: new Date(),
          lastSeen: new Date(),
          totalVisits: 1,
          totalSpent: guestDetails.advanceAmount || 0,
          isDeleted: false,
        };
        setCustomers([...customers, newCustomer]);
      }

      updateTableStatus([tableId], 'Occupied', undefined, guestDetails);
      toast({
        title: 'Guest Checked In',
        description: `Room ${tableId} checked in for ${guestDetails.name}.`,
      });
    }
  };


  const handleDoubleClick = (table: TableType) => {
    const order = orders.find(o => o.tableId === table.id && o.status !== 'Completed');
    if (order) {
      onEditOrder(order);
    } else {
      onCreateOrder(table.id);
    }
  };

  const handleCheckboxChange = (tableId: number, checked: boolean) => {
    setSelectedTables(prev =>
      checked
        ? [...prev, tableId]
        : prev.filter(id => id !== tableId)
    );
  };

  const handleSelectAllTables = (checked: boolean) => {
    if (checked) {
      setSelectedTables(filteredTables.map(t => t.id));
    } else {
      setSelectedTables([]);
    }
  }

  const handleBulkUpdate = (status: TableStatus) => {
    updateTableStatus(selectedTables, status);
    setSelectedTables([]);
  }

  const handleStatusButtonClick = (status: TableStatus | 'All') => {
    if (status !== 'All' && selectedTables.length > 0) {
      handleBulkUpdate(status);
    } else {
      setFilter(status);
      setSelectedTables([]);
    }
  };

  const handleRemoveLastTable = () => {
    if (tables.length > 0) {
      removeLastTable();
      const lastTable = tables.reduce((prev, current) => (prev.id > current.id) ? prev : current);
      setSelectedTables(prev => prev.filter(id => id !== lastTable.id));
    }
  };

  const getLocalReceipt = (orderItems: OrderItem[], discount: number, venueName: string) => {
    if (orderItems.length === 0) return '';

    const pad = (str: string, len: number, char = ' ') => str.padEnd(len, char);
    const subtotal = orderItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
    const total = subtotal * (1 - discount / 100);
    const money = (val: number) => `${currency}${val.toFixed(2)}`;

    let receiptLines = [];
    receiptLines.push('*************************');
    receiptLines.push(`    ${venueName}    `);
    receiptLines.push('*************************');
    receiptLines.push('');
    receiptLines.push('Order Details:');
    orderItems.forEach((item, index) => {
      const lineTotal = item.price * item.quantity;
      const qtyName = `${item.quantity} x ${item.name}`;
      const priceStr = money(lineTotal);
      const line = `${pad(`${index + 1}. ${qtyName}`, 25)} ${priceStr.padStart(10)}`;
      receiptLines.push(line);
    });
    receiptLines.push('');
    receiptLines.push('-------------------------');
    receiptLines.push(`${pad('Subtotal:', 25)} ${money(subtotal).padStart(10)}`);

    if (discount > 0) {
      const discountAmount = subtotal * (discount / 100);
      receiptLines.push(`${pad(`Discount (${discount}%):`, 25)} ${money(-discountAmount).padStart(10)}`);
      receiptLines.push('-------------------------');
    }

    receiptLines.push(`${pad('Total:', 25)} ${`${currency}${total.toFixed(2)}`.padStart(10)}`);
    receiptLines.push('');
    receiptLines.push('   Thank you for dining!   ');
    receiptLines.push('*************************');

    return receiptLines.join('\n');
  };

  const handleOpenPrintDialog = async (e: React.MouseEvent, table: TableType) => {
    e.stopPropagation();
    const order = orders.find(o => o.tableId === table.id && o.status !== 'Completed');
    if (order) {
      const receipt = getLocalReceipt(order.items, 0, "Up & Above"); // Assuming 0 discount for now

      const billForPrint: Bill = {
        id: order.id,
        orderItems: order.items,
        tableId: order.tableId,
        total: order.items.reduce((sum, i) => sum + i.price * i.quantity, 0),
        receiptPreview: receipt,
        timestamp: new Date(),
        orderType: order.orderType,
        createdAt: order.createdAt,
        completedAt: new Date(),
      };
      setSelectedBill(billForPrint);
    } else {
      toast({
        variant: 'destructive',
        title: 'No Active Order',
        description: 'There is no active order for this room to print a bill.',
      });
    }
  };

  const handleOpenQrDialog = (e: React.MouseEvent, table: TableType) => {
    e.stopPropagation();
    setTableForQr(table);
    setIsQrDialogOpen(true);
  };

  const handlePrintReceipt = (bill: Bill) => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Bill for #${bill.id}</title>
            <style>
              body { font-family: monospace; margin: 20px; }
              pre { white-space: pre-wrap; word-wrap: break-word; }
            </style>
          </head>
          <body>
            <pre>${bill.receiptPreview}</pre>
            <script>
              window.onload = function() {
                window.print();
                window.close();
              }
            </script>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
    setSelectedBill(null);
  };

  const openBillsDialog = (bills: Bill[]) => {
    setBillsForDialog(bills);
    setIsBillHistoryDialogOpen(true);
  };

  const handleReserveTable = () => {
    const { hour, minute, period } = reservationTime;
    if (!reservationName || !hour || !minute || !period || !reservationTableId) {
      toast({
        variant: 'destructive',
        title: 'Missing Information',
        description: 'Please provide guest name, a valid arrival time, and select a room.',
      });
      return;
    }

    const fullName = `${reservationSalutation} ${reservationName}`;
    const formattedTime = `${hour}:${minute} ${period}`;
    const reservationDetails = {
      name: fullName,
      mobile: reservationMobile,
      time: formattedTime,
    };

    updateTableStatus([parseInt(reservationTableId)], 'Reserved', reservationDetails);

    // Sync with Customer Database
    const existingCustomer = customers.find(c => c.phone === reservationMobile);
    if (!existingCustomer) {
      const newCustomer: Customer = {
        id: reservationMobile,
        name: fullName,
        phone: reservationMobile,
        email: '',
        address: '',
        firstSeen: new Date(),
        lastSeen: new Date(),
        totalVisits: 0,
        totalSpent: 0,
        isDeleted: false,
      };
      setCustomers([...customers, newCustomer]);
      toast({
        title: 'Customer Added',
        description: `${fullName} has been added to the guest database.`,
      });
    }

    toast({
      title: 'Room Booked!',
      description: `Room ${reservationTableId} is now booked for ${fullName}.`,
    });

    setReservationName('');
    setReservationMobile('');
    setReservationTime({ hour: '12', minute: '00', period: 'PM' });
    setReservationTableId('');
    setReservationSalutation('Mr.');
  };


  return (
    <div className="p-4 space-y-6">

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center gap-4 flex-wrap mb-4">
            <div>
              <CardTitle>{t('Room Management')}</CardTitle>
              <CardDescription>{t('Oversee and manage all hotel rooms, housekeeping, and reservations.')}</CardDescription>
            </div>
            <div className="flex items-center gap-4">
              <Button variant="secondary" className='bg-orange-500 hover:bg-orange-600 text-white' onClick={() => setIsLayoutManagerOpen(true)}>
                <LayoutTemplate className="mr-2 h-4 w-4" />
                <span>{t('Manage Rooms')}</span>
              </Button>
              <Button variant="outline" className='border-amber-500 text-amber-600 hover:bg-amber-50' onClick={() => setIsLostAndFoundOpen(true)}>
                <Backpack className="mr-2 h-4 w-4" />
                <span>{t('Lost & Found')}</span>
              </Button>
              {selectedTables.length > 0 && (
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="select-all"
                    onCheckedChange={(checked) => handleSelectAllTables(Boolean(checked))}
                    checked={selectedTables.length === filteredTables.length && filteredTables.length > 0}
                    disabled={filteredTables.length === 0}
                  />
                  <Label htmlFor="select-all">Select All ({selectedTables.length})</Label>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap p-4 border-t border-b">
            <span className="text-sm font-semibold text-muted-foreground mr-2">{selectedTables.length > 0 ? 'Change selected to:' : 'Filter by:'}</span>
            <Button
              variant={filter === 'All' ? 'default' : 'outline'}
              onClick={() => handleStatusButtonClick('All')}
            >
              All ({tables.length})
            </Button>
            {(Object.keys(statusBaseColors) as TableStatus[]).map(status => {
              const Icon = statusIcons[status];
              return (
                <Button
                  key={status}
                  onClick={() => handleStatusButtonClick(status)}
                  onMouseEnter={() => setHoveredStatus(status)}
                  onMouseLeave={() => setHoveredStatus(null)}
                  variant={filter === status ? 'default' : 'outline'}
                  className={cn(
                    'transition-all',
                    filter !== status && getDynamicColor(status),
                    filter !== status && (status === 'Available' || status === 'Occupied' ? 'text-white' : 'text-black'),
                  )}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  {status === 'Available' ? 'Vacant' : status === 'Reserved' ? 'Booked' : status} ({tables.filter(t => t.status === status).length})
                </Button>
              );
            })}
          </div>
        </CardHeader>


        <CardContent className="pt-6">
          {selectedTables.length > 0 && (
            <div className="flex flex-wrap gap-4 items-center mb-6 animate-in fade-in slide-in-from-left-2">
              <span className="text-xs text-muted-foreground mr-1">{selectedTables.length} selected</span>
              <Button size="sm" variant="outline" className="h-7 text-xs border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100" onClick={() => handleBulkUpdate('Available')}>
                Mark Available
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs border-blue-200 text-blue-700 bg-blue-50 hover:bg-blue-100" onClick={() => handleBulkUpdate('Cleaning')}>
                Mark Cleaning
              </Button>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filteredTables.map((table) => {
              const isSelected = selectedTables.includes(table.id);

              return (
                <div
                  key={table.id}
                  onClick={() => handleTableClick(table)}
                  onDoubleClick={() => handleDoubleClick(table)}
                  className={cn(
                    "relative group flex flex-col justify-between p-4 rounded-2xl transition-all duration-300 cursor-pointer overflow-hidden border-2",
                    table.status === 'Available' ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-emerald-400/50 shadow-lg shadow-emerald-500/20" :
                      table.status === 'Occupied' ? "bg-gradient-to-br from-rose-500 to-pink-600 text-white border-rose-400/50 shadow-lg shadow-rose-500/20" :
                        table.status === 'Reserved' ? "bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-400/50 shadow-lg shadow-amber-500/20" :
                          "bg-gradient-to-br from-blue-500 to-indigo-600 text-white border-blue-400/50 shadow-lg shadow-blue-500/20",
                    isSelected ? "ring-4 ring-white/50 scale-105 z-10" : "hover:scale-[1.02]",
                    "h-44"
                  )}
                >
                  {/* Glass effect background */}
                  <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity" />

                  <div className="flex justify-between items-start relative z-10">
                    <div className="flex flex-col">
                      <span className="font-black text-2xl font-mono tracking-tighter drop-shadow-sm">
                        {table.id}
                      </span>
                      <Badge variant="secondary" className="bg-white/20 text-white border-none text-[10px] h-4 px-1 w-fit mt-1">
                        {t(table.status)}
                      </Badge>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/30 text-white border-none"
                        onClick={(e) => handleOpenQrDialog(e, table)}
                      >
                        <QrCode size={16} />
                      </Button>
                      {table.status === 'Occupied' && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/30 text-white border-none"
                          onClick={(e) => handleOpenPrintDialog(e, table)}
                        >
                          <Printer size={16} />
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col justify-end mt-2 relative z-10">
                    {table.status === 'Occupied' && table.currentGuest ? (
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold truncate leading-none">{table.currentGuest.name}</p>
                        <div className="flex items-center justify-between text-[10px] opacity-90 pt-1">
                          <span className="flex items-center gap-1 font-medium"><Users size={10} /> {table.currentGuest.guestsCount}</span>
                          {table.currentGuest.checkInTime && (
                            <span className="flex items-center gap-1 font-medium"><Clock size={10} /> {formatDistanceToNow(new Date(table.currentGuest.checkInTime))}</span>
                          )}
                        </div>
                      </div>
                    ) : table.status === 'Reserved' && table.reservationDetails ? (
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold truncate leading-none">{table.reservationDetails.name}</p>
                        <p className="text-[10px] flex items-center gap-1 opacity-90 font-medium">
                          <Bookmark size={10} /> {table.reservationDetails.time}
                        </p>
                      </div>
                    ) : (
                      <div className="opacity-80">
                        <p className="text-xs font-semibold">{table.name || 'Standard Room'}</p>
                        <p className="text-[10px] uppercase tracking-wider font-bold mt-1 opacity-60">Ready for Check-in</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {filteredTables.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground bg-muted/10 rounded-xl border border-dashed">
              <Armchair className="h-10 w-10 mb-2 opacity-20" />
              <p className="text-sm">No rooms found with status "{filter}".</p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 mt-6">
        <div className="lg:col-span-3 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><BookMarked /> Book a Room</CardTitle>
              <CardDescription>Book a room for a future date or time.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-4 items-end">
                <div className='space-y-2'>
                  <Label htmlFor="guest-salutation">Title</Label>
                  <Select value={reservationSalutation} onValueChange={setReservationSalutation}>
                    <SelectTrigger id="guest-salutation" className="w-[80px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Mr.">Mr.</SelectItem>
                      <SelectItem value="Mrs.">Mrs.</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="guest-name">Guest Name</Label>
                  <Input ref={reservationNameInputRef} id="guest-name" value={reservationName} onChange={(e) => setReservationName(e.target.value)} />
                </div>
                <div className="space-y-2 col-span-2">
                  <Label htmlFor="guest-mobile">Mobile No. (Optional)</Label>
                  <Input id="guest-mobile" value={reservationMobile} onChange={(e) => setReservationMobile(e.target.value)} />
                </div>
                <div className="space-y-2 col-span-2">
                  <Label>Time of Arrival</Label>
                  <div className="flex items-center gap-1">
                    <Select value={reservationTime.hour} onValueChange={(v) => setReservationTime(p => ({ ...p, hour: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 12 }, (_, i) => (
                          <SelectItem key={i + 1} value={String(i + 1).padStart(2, '0')}>{String(i + 1).padStart(2, '0')}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="font-bold">:</span>
                    <Select value={reservationTime.minute} onValueChange={(v) => setReservationTime(p => ({ ...p, minute: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 60 }, (_, i) => (
                          <SelectItem key={i} value={String(i).padStart(2, '0')}>{String(i).padStart(2, '0')}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={reservationTime.period} onValueChange={(v) => setReservationTime(p => ({ ...p, period: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AM">AM</SelectItem>
                        <SelectItem value="PM">PM</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2 col-span-2">
                  <Label>Room Selection</Label>
                  <Select value={reservationTableId} onValueChange={setReservationTableId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a Room" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableTables.map(table => (
                        <SelectItem key={table.id} value={String(table.id)}>
                          Room {table.id}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button className="w-full" onClick={handleReserveTable}>Book Room</Button>
              <Button variant="destructive" className="w-full" onClick={() => setIsCancelReservationDialogOpen(true)}>Cancel Booking</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Current Bookings</CardTitle>
              <CardDescription>A list of upcoming bookings.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="max-h-48 overflow-y-auto space-y-2">
                {reservedTables.length > 0 ? reservedTables.map(table => (
                  <div key={table.id} className="p-3 rounded-lg border bg-muted/50 flex justify-between items-center">
                    <div>
                      <p className="font-bold">Room {table.id}</p>
                      <p className="text-sm text-muted-foreground">{table.reservationDetails?.name}</p>
                    </div>
                    <p className="font-semibold">{table.reservationDetails?.time}</p>
                  </div>
                )) : (
                  <p className="text-center text-muted-foreground py-8">No rooms are currently reserved.</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Guest Details (Check-In / Check-Out)</CardTitle>
              <CardDescription>Manage currently occupied and reserved rooms.</CardDescription>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <LayoutTemplate className="mr-2 h-4 w-4" /> Room Performance
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-4xl">
                <DialogHeader>
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <DialogTitle>Room Performance ({performanceTimeframe === 'today' ? 'Today' : performanceTimeframe === 'week' ? 'This Week' : 'This Month'})</DialogTitle>
                      <DialogDescription>
                        {performanceTimeframe === 'today' ? 'Daily' : performanceTimeframe === 'week' ? 'Weekly' : 'Monthly'} turnover and revenue metrics.
                      </DialogDescription>
                    </div>
                    <div className="flex bg-muted p-1 rounded-lg border">
                      {(['today', 'week', 'month'] as const).map((tf) => (
                        <Button
                          key={tf}
                          size="sm"
                          variant={performanceTimeframe === tf ? 'secondary' : 'ghost'}
                          className={cn("text-xs h-7 px-4", performanceTimeframe === tf && "bg-background shadow-sm")}
                          onClick={() => setPerformanceTimeframe(tf)}
                        >
                          {tf.charAt(0).toUpperCase() + tf.slice(1)}
                        </Button>
                      ))}
                    </div>
                  </div>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('Room')} No.</TableHead>
                        <TableHead>{t('Turnover')}</TableHead>
                        <TableHead>{t('Total Revenue')}</TableHead>
                        <TableHead>{t('Avg. Order Value')}</TableHead>
                        <TableHead>{t('Avg. Duration')}</TableHead>
                        <TableHead className="text-right">{t('Actions')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tablePerformanceData.map(p => (
                        <TableRow key={p.id}>
                          <TableCell className="font-bold text-lg">{p.id}</TableCell>
                          <TableCell className="font-semibold">{p.turnover}</TableCell>
                          <TableCell className="font-semibold text-green-600">Rs.{p.revenue.toFixed(2)}</TableCell>
                          <TableCell className="font-semibold">Rs.{p.aov.toFixed(2)}</TableCell>
                          <TableCell className="font-semibold">{p.avgDuration > 0 ? `${p.avgDuration.toFixed(0)} min` : 'N/A'}</TableCell>
                          <TableCell className="text-right">
                            <Button variant="outline" size="sm" onClick={() => openBillsDialog(p.bills)} disabled={p.bills.length === 0}>
                              <Eye className="mr-2 h-4 w-4" /> View Bills
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            <div className="max-h-[60vh] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Room</TableHead>
                    <TableHead>Guest Name</TableHead>
                    <TableHead>Mobile</TableHead>
                    <TableHead>Origin / Dest.</TableHead>
                    <TableHead>Check-In Time</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tables.filter(t => t.status === 'Occupied' || t.status === 'Reserved').length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        No active guests or check-ins found.
                      </TableCell>
                    </TableRow>
                  )}
                  {tables.filter(t => t.status === 'Occupied').map(room => (
                    <TableRow key={room.id}>
                      <TableCell className="font-bold"><Badge variant="outline" className="bg-rose-100 text-rose-700 border-rose-200">Room {room.id}</Badge></TableCell>
                      <TableCell className="font-medium">{room.currentGuest?.name || 'Unknown'}</TableCell>
                      <TableCell>{room.currentGuest?.mobile || '-'}</TableCell>
                      <TableCell className="text-xs">
                        <div className="flex flex-col">
                          <span>From: {room.currentGuest?.origin || '-'}</span>
                          <span>To: {room.currentGuest?.destination || '-'}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {room.currentGuest?.checkInTime ? formatDistanceToNow(new Date(room.currentGuest.checkInTime), { addSuffix: true }) : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" className="bg-rose-500 hover:bg-rose-600 text-white" onClick={() => setOccupiedTableAction(room)}>
                          Check Out
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {tables.filter(t => t.status === 'Reserved').map(room => (
                    <TableRow key={room.id}>
                      <TableCell className="font-bold"><Badge variant="outline" className="bg-amber-100 text-amber-700 border-amber-200">Room {room.id}</Badge></TableCell>
                      <TableCell className="font-medium">{room.reservationDetails?.name}</TableCell>
                      <TableCell>{room.reservationDetails?.mobile || '-'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">Reserved (Not Checked In)</TableCell>
                      <TableCell>{room.reservationDetails?.time}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" className="bg-emerald-500 hover:bg-emerald-600 text-white" onClick={() => handleOpenCheckIn(room)}>
                          Check In
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={isLayoutManagerOpen} onOpenChange={setIsLayoutManagerOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Manage Rooms</DialogTitle>
            <DialogDescription>
              Add new rooms or manage display settings.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">

            <div className="space-y-4 border rounded-lg p-3">
              <h4 className="font-medium text-sm">Add New Room</h4>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="Room No. (e.g. 101)"
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(e.target.value)}
                  type="number"
                />
                <Input
                  placeholder="Name (e.g. Suite)"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                />
              </div>
              <Button className="w-full" onClick={() => {
                if (newRoomId) {
                  addTable({ id: parseInt(newRoomId), name: newRoomName || `Room ${newRoomId}` });
                  setNewRoomId('');
                  setNewRoomName('');
                } else {
                  toast({ variant: 'destructive', title: "Error", description: "Please enter a room number." });
                }
              }}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Room
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" disabled={tables.length === 0} className="w-full">
                    <Trash2 className="mr-2 h-4 w-4" /> Remove Last
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently remove the last room. This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleRemoveLastTable}>Delete</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              <Button variant="outline" className="w-full" onClick={() => setIsEditDetailsDialogOpen(true)}>
                <Edit className="mr-2 h-4 w-4" /> Edit Details
              </Button>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="show-occupancy" className="text-sm cursor-pointer">Show Occupancy Counter</Label>
                <Switch
                  id="show-occupancy"
                  checked={showOccupancy}
                  onCheckedChange={setShowOccupancy}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="show-table-details-pos" className="text-sm cursor-pointer">Show room details on main</Label>
                <Switch
                  id="show-table-details-pos"
                  checked={showTableDetailsOnPOS}
                  onCheckedChange={setShowTableDetailsOnPOS}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="show-reservation-time-pos" className="text-sm cursor-pointer">Show reserved details on main</Label>
                <Switch
                  id="show-reservation-time-pos"
                  checked={showReservationTimeOnPOS}
                  onCheckedChange={setShowReservationTimeOnPOS}
                />
              </div>
            </div>

          </div>
          <DialogFooter>
            <Button onClick={() => setIsLayoutManagerOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      );

      <Dialog open={!!selectedBill} onOpenChange={() => setSelectedBill(null)}>
        <DialogContent>
          {selectedBill && (
            <>
              <DialogHeader>
                <DialogTitle>Bill for Room {selectedBill.tableId}</DialogTitle>
              </DialogHeader>
              <div className="py-4 font-mono max-h-96 overflow-y-auto">
                <pre className="text-sm whitespace-pre-wrap bg-muted p-4 rounded-md">
                  {selectedBill?.receiptPreview}
                </pre>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setSelectedBill(null)}>Cancel</Button>
                <Button onClick={() => handlePrintReceipt(selectedBill)}>
                  <Printer className="mr-2 h-4 w-4" /> Print Bill
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isBillHistoryDialogOpen} onOpenChange={setIsBillHistoryDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Bill History for Room {billsForDialog[0]?.tableId}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bill ID</TableHead>
                  <TableHead>Date &amp; Time</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead className="text-center">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {billsForDialog.map(bill => (
                  <TableRow key={bill.id}>
                    <TableCell>{bill.id}</TableCell>
                    <TableCell>{format(new Date(bill.timestamp), 'Pp')}</TableCell>
                    <TableCell>₹{bill.total.toFixed(2)}</TableCell>
                    <TableCell className="text-center">
                      <Button variant="ghost" size="icon" onClick={() => setSelectedBill(bill)}><Eye className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => handlePrintReceipt(bill)}><Printer className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reservedTableAction} onOpenChange={() => setReservedTableAction(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('Reservation for Room')} {reservedTableAction?.id}</DialogTitle>
            <DialogDescription>
              {t('Guest')}: {reservedTableAction?.reservationDetails?.name || t('N/A')} {t('at')} {reservedTableAction?.reservationDetails?.time || t('N/A')}.
              <br />
              {t('What would you like to do?')}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-4">
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => {
                if (reservedTableAction) {
                  updateTableStatus([reservedTableAction.id], 'Available', undefined);
                  setReservedTableAction(null);
                }
              }}
            >
              <BookmarkX className="mr-2 h-4 w-4" />
              {t('Cancel Reservation')}
            </Button>
            <Button
              className="w-full bg-orange-500 hover:bg-orange-600 text-white"
              onClick={() => {
                if (reservedTableAction) {
                  handleOpenCheckIn(reservedTableAction);
                  setReservedTableAction(null);
                }
              }}
            >
              <UserCheck className="mr-2 h-4 w-4" />
              {t('Guest Has Arrived')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!occupiedTableAction} onOpenChange={() => setOccupiedTableAction(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('Room')} {occupiedTableAction?.id} {t('is Occupied')}</DialogTitle>
            <DialogDescription>
              {occupiedTableAction?.currentGuest ?
                `Guest: ${occupiedTableAction.currentGuest.name} | Mobile: ${occupiedTableAction.currentGuest.mobile}` :
                t('What would you like to do for this room?')
              }
            </DialogDescription>
          </DialogHeader>
          {/* Display Guest Details if Available */}
          {occupiedTableAction?.currentGuest && (
            <div className="bg-muted p-3 rounded-md text-sm space-y-1 mb-2">
              <p><strong>Origin:</strong> {occupiedTableAction.currentGuest.origin}</p>
              <p><strong>Destination:</strong> {occupiedTableAction.currentGuest.destination}</p>
              <p><strong>Purpose:</strong> {occupiedTableAction.currentGuest.purpose}</p>
              <p><strong>Advance:</strong> {currency}{occupiedTableAction.currentGuest.advanceAmount}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-4">
            <Button variant="outline" className="w-full" onClick={(e) => {
              if (occupiedTableAction) {
                handleOpenPrintDialog(e, occupiedTableAction);
              }
              setOccupiedTableAction(null);
            }}>
              <Printer className="mr-2 h-4 w-4" /> {t('Show Bill')}
            </Button>
            <Button variant="outline" className="w-full" onClick={() => {
              if (occupiedTableAction) {
                const order = orders.find(o => o.tableId === occupiedTableAction.id && o.status !== 'Completed');
                if (order) onEditOrder(order);
                else onCreateOrder(occupiedTableAction.id);
              }
              setOccupiedTableAction(null);
            }}>
              <Edit className="mr-2 h-4 w-4" /> {t('Edit Order')}
            </Button>
            <Button className="w-full bg-orange-500 hover:bg-orange-600 text-white" onClick={() => {
              if (occupiedTableAction) {
                const order = orders.find(o => o.tableId === occupiedTableAction.id && o.status !== 'Completed');
                if (order) onEditOrder(order);
                else onCreateOrder(occupiedTableAction.id);
              }
              setOccupiedTableAction(null);
            }}>
              <Check className="mr-2 h-4 w-4" /> {t('Check Out / Pay')}
            </Button>
            <Button variant="secondary" className="w-full" onClick={() => {
              // Placeholder for Laundry Service
              toast({ title: "Laundry Service", description: "Laundry/Dry Clean request initiated." });
              setOccupiedTableAction(null);
            }}>
              <div className="flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-shirt"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" /></svg>
                {t('Laundry / Dry Clean')}
              </div>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!availableTableAction} onOpenChange={() => setAvailableTableAction(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Room {availableTableAction?.id} {t('is Vacant')}</DialogTitle>
            <DialogDescription>{t('What would you like to do?')}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-4">
            <Button
              variant="outline"
              className="w-full bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700"
              onClick={() => {
                if (availableTableAction) {
                  handleOpenCheckIn(availableTableAction);
                }
              }}
            >
              <UserCheck className="mr-2 h-4 w-4" /> {t('Check In Guest')}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                if (availableTableAction) {
                  setReservationTableId(String(availableTableAction.id));
                  setAvailableTableAction(null);
                  setTimeout(() => {
                    reservationNameInputRef.current?.focus();
                  }, 100);
                }
              }}
            >
              <Bookmark className="mr-2 h-4 w-4" /> {t('Book Room')}
            </Button>
            <Button
              className="w-full bg-orange-500 hover:bg-orange-600 text-white"
              onClick={() => {
                if (availableTableAction) {
                  onCreateOrder(availableTableAction.id);
                }
                setAvailableTableAction(null);
              }}
            >
              <CookingPot className="mr-2 h-4 w-4" /> {t('Room Service')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CheckInDialog
        isOpen={isCheckInDialogOpen}
        onOpenChange={setIsCheckInDialogOpen}
        room={checkInRoom}
        onSubmit={onCheckInSubmit}
      />

      <CancelReservationDialog
        isOpen={isCancelReservationDialogOpen}
        onOpenChange={setIsCancelReservationDialogOpen}
        tables={tables}
        updateTableStatus={updateTableStatus}
      />

      <EditTableDetailsDialog
        isOpen={isEditDetailsDialogOpen}
        onOpenChange={setIsEditDetailsDialogOpen}
        tables={tables}
        onSave={(tableId, details) => updateTableDetails(tableId, details)}
      />

      <TableQrDialog
        isOpen={isQrDialogOpen}
        onOpenChange={setIsQrDialogOpen}
        table={tableForQr}
      />

      <Dialog open={isLostAndFoundOpen} onOpenChange={setIsLostAndFoundOpen}>
        <DialogContent className="max-w-6xl h-[90vh] overflow-y-auto p-0 border-none bg-transparent shadow-none">
          <LostAndFound />
        </DialogContent>
      </Dialog>

    </div >
  );
}
