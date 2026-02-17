"use client";

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Search, Plus, MapPin, Calendar, User, Tag, CheckCircle2, XCircle } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

type LostItemStatus = 'Lost' | 'Found' | 'Claimed' | 'Resolved';

interface LostItem {
    id: string;
    name: string;
    description: string;
    location: string;
    date: string;
    status: LostItemStatus;
    reportedBy: string;
    contactInfo?: string;
    image?: string;
    claimedBy?: string;
}

export default function LostAndFound() {
    const [items, setItems] = useState<LostItem[]>([
        {
            id: '1',
            name: 'Gold Watch',
            description: 'Rolex watch found in the lobby near the fountain.',
            location: 'Lobby',
            date: '2024-01-18',
            status: 'Found',
            reportedBy: 'Staff: John Doe',
        },
        {
            id: '2',
            name: 'Black Leather Wallet',
            description: 'Contains ID and credit cards. Found in Room 302.',
            location: 'Room 302',
            date: '2024-01-19',
            status: 'Found',
            reportedBy: 'Housekeeping',
        },
        {
            id: '3',
            name: 'Blue Umbrella',
            description: 'Left at the restaurant entrance.',
            location: 'Restaurant',
            date: '2024-01-17',
            status: 'Claimed',
            reportedBy: 'Guest: Mr. Smith',
            claimedBy: 'Mr. Smith (Room 101)',
        }
    ]);

    const [searchTerm, setSearchTerm] = useState('');
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
    const [filterStatus, setFilterStatus] = useState<LostItemStatus | 'All'>('All');

    // Form State
    const [newName, setNewName] = useState('');
    const [newDesc, setNewDesc] = useState('');
    const [newLocation, setNewLocation] = useState('');
    const [newStatus, setNewStatus] = useState<LostItemStatus>('Found');
    const [newReporter, setNewReporter] = useState('');

    // Claim Dialog State
    const [isClaimDialogOpen, setIsClaimDialogOpen] = useState(false);
    const [claimingItemId, setClaimingItemId] = useState<string | null>(null);
    const [claimantName, setClaimantName] = useState('');
    const [claimantContact, setClaimantContact] = useState('');

    const handleAddItem = () => {
        if (!newName || !newLocation) return;

        const newItem: LostItem = {
            id: Math.random().toString(36).substr(2, 9),
            name: newName,
            description: newDesc,
            location: newLocation,
            date: new Date().toISOString().split('T')[0],
            status: newStatus,
            reportedBy: newReporter || 'Anonymous',
        };

        setItems([newItem, ...items]);
        setIsAddDialogOpen(false);
        resetForm();
    };

    const handleClaimSubmit = () => {
        if (!claimingItemId || !claimantName) return;

        const updated = items.map(i => i.id === claimingItemId ? {
            ...i,
            status: 'Claimed' as LostItemStatus,
            claimedBy: `${claimantName} ${claimantContact ? `(${claimantContact})` : ''}`
        } : i);

        setItems(updated);
        setIsClaimDialogOpen(false);
        setClaimingItemId(null);
        setClaimantName('');
        setClaimantContact('');
    };

    const resetForm = () => {
        setNewName('');
        setNewDesc('');
        setNewLocation('');
        setNewStatus('Found');
        setNewReporter('');
    };

    const filteredItems = items.filter(item => {
        const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.description.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesFilter = filterStatus === 'All' || item.status === filterStatus;

        return matchesSearch && matchesFilter;
    });

    const getStatusColor = (status: LostItemStatus) => {
        switch (status) {
            case 'Found': return 'bg-yellow-500 hover:bg-yellow-600';
            case 'Lost': return 'bg-red-500 hover:bg-red-600';
            case 'Claimed': return 'bg-green-500 hover:bg-green-600';
            case 'Resolved': return 'bg-blue-500 hover:bg-blue-600';
            default: return 'bg-gray-500';
        }
    };

    return (
        <div className="space-y-6 p-6 h-full bg-slate-50/50 dark:bg-slate-900/50 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-amber-500 to-orange-600 bg-clip-text text-transparent">Lost & Found Registry</h2>
                    <p className="text-muted-foreground mt-1">Track and manage items reported lost or found within the hotel premises.</p>
                </div>
                <Button onClick={() => setIsAddDialogOpen(true)} className="bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white shadow-lg">
                    <Plus className="mr-2 h-4 w-4" /> Report Item
                </Button>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search details..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-8 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                    />
                </div>
                <Select value={filterStatus} onValueChange={(val: any) => setFilterStatus(val)}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Filter Status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="All">All Items</SelectItem>
                        <SelectItem value="Found">Found Items</SelectItem>
                        <SelectItem value="Lost">Lost Reports</SelectItem>
                        <SelectItem value="Claimed">Claimed</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredItems.map((item) => (
                    <Card key={item.id} className="overflow-hidden border-none shadow-md hover:shadow-xl transition-all duration-300 group bg-white dark:bg-slate-950">
                        <div className={`h-2 w-full ${getStatusColor(item.status)}`} />
                        <CardHeader className="pb-2">
                            <div className="flex justify-between items-start">
                                <Badge variant="outline" className={`${getStatusColor(item.status)} text-white border-none shadow-sm mb-2`}>
                                    {item.status}
                                </Badge>
                                <span className="text-xs text-muted-foreground flex items-center">
                                    <Calendar className="mr-1 h-3 w-3" /> {item.date}
                                </span>
                            </div>
                            <CardTitle className="text-lg group-hover:text-amber-600 transition-colors">{item.name}</CardTitle>
                            <CardDescription className="line-clamp-2">{item.description}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-2 text-sm">
                                <div className="flex items-center text-muted-foreground">
                                    <MapPin className="mr-2 h-4 w-4 text-amber-500" />
                                    {item.location}
                                </div>
                                <div className="flex items-center text-muted-foreground">
                                    <User className="mr-2 h-4 w-4 text-amber-500" />
                                    {item.claimedBy ? (
                                        <span className="font-semibold text-green-600">Claimed by: {item.claimedBy}</span>
                                    ) : (
                                        <span>Reported by: {item.reportedBy}</span>
                                    )}
                                </div>
                            </div>

                            {item.status === 'Found' && (
                                <Button variant="outline" className="w-full mt-4 border-amber-200 hover:bg-amber-50 dark:border-amber-900/30 dark:hover:bg-amber-900/20"
                                    onClick={() => {
                                        setClaimingItemId(item.id);
                                        setClaimantName('');
                                        setClaimantContact('');
                                        setIsClaimDialogOpen(true);
                                    }}
                                >
                                    <CheckCircle2 className="mr-2 h-4 w-4 text-green-500" /> Mark as Claimed
                                </Button>
                            )}
                            {item.status === 'Lost' && (
                                <Button variant="outline" className="w-full mt-4 border-blue-200 hover:bg-blue-50 dark:border-blue-900/30 dark:hover:bg-blue-900/20"
                                    onClick={() => {
                                        const updated = items.map(i => i.id === item.id ? { ...i, status: 'Found' as LostItemStatus } : i);
                                        setItems(updated);
                                    }}
                                >
                                    <Search className="mr-2 h-4 w-4 text-blue-500" /> Mark as Found
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                ))}
            </div>

            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Report Item</DialogTitle>
                        <DialogDescription>
                            Enter details of the item found or lost.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="name" className="text-right">
                                Item Name
                            </Label>
                            <Input
                                id="name"
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                                className="col-span-3"
                                placeholder="e.g. Blue Umbrella"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="status" className="text-right">
                                Status
                            </Label>
                            <Select value={newStatus} onValueChange={(val: any) => setNewStatus(val)}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Found">Found (We have it)</SelectItem>
                                    <SelectItem value="Lost">Lost (Guest reported)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="location" className="text-right">
                                Location
                            </Label>
                            <Input
                                id="location"
                                value={newLocation}
                                onChange={(e) => setNewLocation(e.target.value)}
                                className="col-span-3"
                                placeholder="e.g. Room 101, Lobby"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="reporter" className="text-right">
                                Reported By
                            </Label>
                            <Input
                                id="reporter"
                                value={newReporter}
                                onChange={(e) => setNewReporter(e.target.value)}
                                className="col-span-3"
                                placeholder="Name of finder/guest"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="desc" className="text-right">
                                Description
                            </Label>
                            <Input
                                id="desc"
                                value={newDesc}
                                onChange={(e) => setNewDesc(e.target.value)}
                                className="col-span-3"
                                placeholder="Details about the item..."
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button onClick={handleAddItem}>Save Report</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isClaimDialogOpen} onOpenChange={setIsClaimDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Claim Item</DialogTitle>
                        <DialogDescription>
                            Enter details of the person claiming this item.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="claimantName" className="text-right">
                                Name
                            </Label>
                            <Input
                                id="claimantName"
                                value={claimantName}
                                onChange={(e) => setClaimantName(e.target.value)}
                                className="col-span-3"
                                placeholder="Details of claimer"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="claimantContact" className="text-right">
                                Contact
                            </Label>
                            <Input
                                id="claimantContact"
                                value={claimantContact}
                                onChange={(e) => setClaimantContact(e.target.value)}
                                className="col-span-3"
                                placeholder="ID / Room No / Phone"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button onClick={handleClaimSubmit} disabled={!claimantName}>Confirm Claim</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
